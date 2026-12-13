import type { OrderChatEntry, OrderChatHistory } from "../../../src/shared/contracts/order-chat";
import { ApiError } from "../../../src/shared/errors";
import { type ChatActor, chatOrder } from "./access";

type EntryRow = { id: number; createdAt: number; event: string; details: string | null };
const visible = `event IN ('chat.buyer','chat.seller','order.accept','order.markReady','order.handOver','order.markPickedUp',
'order.complete','order.cancel','order.cancelled','order.recordPayment','composition.proposed','composition.applied',
'composition.answered','composition.expired','time.pending','time.accepted','time.withdrawn','time.kept')`;
const pageSize = 20;

export function orderChatHistory(
  storage: DurableObjectStorage,
  actor: ChatActor,
  number: number,
  { before, after }: { before?: number; after?: number },
): OrderChatHistory {
  if (before !== undefined && after !== undefined) throw new ApiError("VALIDATION", "Выберите направление истории");
  const order = chatOrder(storage, number, actor);
  const older = after === undefined;
  const rows = storage.sql
    .exec<EntryRow>(
      `SELECT id,created_at AS createdAt,event,details FROM buyer_order_events WHERE order_number=? AND ${visible}
      ${before ? "AND id<?" : after ? "AND id>?" : ""}
      ORDER BY id ${older ? "DESC" : "ASC"} LIMIT ?`,
      number,
      ...((before ?? after) ? [before ?? after ?? 0] : []),
      pageSize + 1,
    )
    .toArray();
  const page = rows.slice(0, pageSize);
  const entries = page.map((row): OrderChatEntry => {
    const { id, createdAt, event } = row;
    if (event === "chat.buyer" || event === "chat.seller") {
      const payload = JSON.parse(row.details ?? "{}") as { text?: string; mediaId?: string };
      return { id, createdAt, kind: "message", side: event === "chat.buyer" ? "buyer" : "seller", ...payload };
    }
    const change =
      event === "composition.proposed" || event === "time.pending"
        ? (JSON.parse(row.details ?? "{}") as { changeId?: string; change?: { id?: string; by?: ChatActor["side"] } })
        : undefined;
    const pending =
      event === "composition.proposed"
        ? actor.side === "buyer" && !!order.compositionId && order.compositionId === change?.changeId
        : order.timeChangeBy !== actor.side && !!order.timeChangeId && order.timeChangeId === change?.change?.id;
    return {
      id,
      createdAt,
      event,
      kind: "event",
      side: "system",
      ...(pending && {
        pending: true,
        changeId:
          event === "composition.proposed" ? (order.compositionId ?? undefined) : (order.timeChangeId ?? undefined),
      }),
    };
  });
  const cursor = rows.length > pageSize ? page.at(-1)?.id : undefined;
  const canSeeBalance = actor.side === "buyer" || actor.payments;
  return {
    entries: older ? entries.reverse() : entries,
    cursor,
    writable: !!order.writable,
    closesAt: order.closesAt ?? undefined,
    number,
    stage: order.status,
    image: order.image ? JSON.parse(order.image) : null,
    name: actor.side === "seller" ? (order.name ?? "Покупатель") : undefined,
    ...(canSeeBalance &&
      order.debt && { balance: { amountMinor: order.debt, currency: order.currency, kind: "topUp" as const } }),
    ...(canSeeBalance &&
      order.refund && { balance: { amountMinor: order.refund, currency: order.currency, kind: "refund" as const } }),
  };
}

export { orderChatList } from "./list";
