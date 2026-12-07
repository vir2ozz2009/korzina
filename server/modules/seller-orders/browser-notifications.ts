import type { Seller } from "../../auth/roles";
export function browserOrderCount(storage: DurableObjectStorage, seller: Seller) {
  const orders = seller.role === "owner" || seller.permissions.includes("orders"),
    money = seller.role === "owner" || seller.permissions.includes("payments");
  return storage.sql
    .exec<{ count: number }>(
      `SELECT COUNT(*) AS count FROM orders WHERE (? AND status='placed') OR (? AND (payment_status='pending_review' OR json_extract(fulfillment_state,'$.topUp.status')='pending_review'))`,
      +orders,
      +money,
    )
    .one().count;
}
export function browserOrderEvent(storage: DurableObjectStorage, number: number, topics: string[]) {
  const row = storage.sql
    .exec<{ version: number; created_at: number; payment_status: string; status: string; receipt: string | null }>(
      `SELECT o.version,o.created_at,o.payment_status,o.status,(SELECT id FROM workday_notice e WHERE e.order_number=o.number AND e.kind='receipt' AND e.revision=o.version AND e.created_at>? ORDER BY e.rowid DESC LIMIT 1) AS receipt FROM orders o WHERE o.number=?`,
      Date.now() - 30_000,
      number,
    )
    .toArray()[0];
  if (!row) return undefined;
  if (row.version === 0 && row.created_at > Date.now() - 30_000 && row.status === "placed") {
    if (topics.includes("newOrders")) return { id: `new:${number}`, kind: "new", number };
    if (topics.includes("paymentsAndReceipts") && row.payment_status === "pending_review")
      return { id: `initial:${number}`, kind: "receipt", number };
  }
  return row.receipt && topics.includes("paymentsAndReceipts")
    ? { id: row.receipt, kind: "receipt", number }
    : undefined;
}
