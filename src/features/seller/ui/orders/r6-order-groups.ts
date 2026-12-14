import type { SellerOrderSummary } from "../../../../shared/contracts/seller-order";
import { shopDateTime } from "../../../../shared/datetime";

export function activeOrderGroups(orders: SellerOrderSummary[], timeZone: string, now: number) {
  const local = shopDateTime(now, timeZone);
  const groups = new Map<string, SellerOrderSummary[]>();
  for (const order of orders) {
    const key = !order.receivingAt
      ? "none"
      : order.receivingAt < `${local.date}T${local.time}`
        ? "overdue"
        : order.receivingAt.slice(0, 10);
    const rows = groups.get(key) ?? [];
    rows.push(order);
    groups.set(key, rows);
  }
  return new Map(
    [...groups].sort(([a], [b]) =>
      a === b ? 0 : a === "overdue" || b === "none" ? -1 : b === "overdue" || a === "none" ? 1 : a.localeCompare(b),
    ),
  );
}
