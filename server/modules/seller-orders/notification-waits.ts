import { orderWorkflow } from "../checkout/order-workflow";
import { rowFor } from "./notification-model";

function insertWait(
  storage: DurableObjectStorage,
  id: string,
  kind: string,
  number: number,
  created: number,
  token: string | null = null,
  day: string | null = null,
  assigned = created,
) {
  storage.sql.exec(
    `INSERT OR IGNORE INTO notification_waits(id,kind,order_number,token,created_at,assigned_at,day,due_at) VALUES(?,?,?,?,?,?,?,0)`,
    id,
    kind,
    number,
    token,
    created,
    assigned,
    day,
  );
}
export function recordOrderWaits(storage: DurableObjectStorage, number: number, created: number) {
  const start = storage.sql
    .exec<{ value: string }>("SELECT value FROM settings WHERE key='notify_min_order_start'")
    .one().value;
  if (number <= Number(start)) return;
  const order = rowFor(storage, number);
  if (!order || order.status === "cancelled") return;
  if (
    order.status === "placed" &&
    !storage.sql
      .exec(
        "SELECT 1 FROM buyer_order_events WHERE order_number=? AND event IN ('order.accept','order.cancel','order.cancelled') LIMIT 1",
        number,
      )
      .toArray().length
  )
    insertWait(storage, `remind:accept:${number}`, "reminder.accept", number, created);
  if (
    order.payment_status === "pending_review" &&
    order.proof_media_id &&
    !storage.sql.exec("SELECT 1 FROM workday_notice WHERE order_number=? AND kind='receipt' LIMIT 1", number).toArray()
      .length
  )
    insertWait(
      storage,
      `remind:proof:${number}:${order.proof_media_id}`,
      "reminder.receipt",
      number,
      created,
      order.proof_media_id,
    );
  const snapshot = JSON.parse(order.snapshot);
  if (snapshot.telegramLinked && /^telegram:\d+$/u.test(order.customer)) {
    const change = storage.sql
      .exec<{ created_at: number }>(
        "SELECT created_at FROM buyer_order_events WHERE order_number=? AND event='time.accepted' ORDER BY id DESC LIMIT 1",
        number,
      )
      .toArray()[0];
    insertWait(
      storage,
      `remind:morning:${number}`,
      "reminder.morning",
      number,
      created,
      null,
      snapshot.time?.date ?? null,
      change?.created_at ?? created,
    );
  }
}
export function recordReceiptWaits(storage: DurableObjectStorage) {
  const rows = storage.sql
    .exec<{ cursor: number; id: string; order_number: number; created_at: number }>(
      `SELECT rowid AS cursor,id,order_number,created_at FROM workday_notice WHERE kind='receipt' AND rowid>CAST((SELECT value FROM settings WHERE key='notify_min_receipt_cursor') AS INTEGER) ORDER BY rowid LIMIT 40`,
    )
    .toArray();
  storage.transactionSync(() => {
    for (const event of rows) {
      const order = rowFor(storage, event.order_number);
      if (!order || order.status === "cancelled") continue;
      const token = event.id.slice(`receipt:${order.number}:`.length);
      const topUp = orderWorkflow(order).topUp;
      const top = topUp?.status === "pending_review" && topUp.proof === token;
      if (top || (order.payment_status === "pending_review" && order.proof_media_id === token))
        insertWait(
          storage,
          `remind:${top ? "topup" : "proof"}:${order.number}:${token}`,
          "reminder.receipt",
          order.number,
          event.created_at,
          token,
        );
    }
    if (rows.length)
      storage.sql.exec("UPDATE settings SET value=? WHERE key='notify_min_receipt_cursor'", rows.at(-1)?.cursor ?? 0);
  });
  return rows.length === 40;
}
