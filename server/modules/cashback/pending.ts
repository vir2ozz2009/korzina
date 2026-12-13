import type { OrderSnapshot } from "../../../src/shared/contracts/checkout";
import { ApiError } from "../../../src/shared/errors";
import { decodeCashbackJson } from "./encoding";
import { type CashbackOrderState, cashbackEarnMinor } from "./state";

export function pendingCashback(storage: DurableObjectStorage, customer: string, cursor?: string) {
  if (cursor && !/^\d+$/u.test(cursor)) throw new ApiError("VALIDATION", "Страница истории недоступна");
  const rows = storage.sql
    .exec<{ number: number; snapshot: string; state: string; refund: string | null }>(
      `SELECT o.number,o.snapshot,c.state,json_extract(o.fulfillment_state,'$.finance.salesRefund') AS refund
     FROM orders o JOIN cashback_orders c ON c.number=o.number WHERE o.customer=?
       AND o.status IN ('placed','accepted','ready','handed') ${cursor ? "AND o.number<?" : ""}
     ORDER BY o.number DESC LIMIT 11`,
      customer,
      ...(cursor ? [Number(cursor)] : []),
    )
    .toArray();
  return {
    items: rows.slice(0, 10).map((row) => {
      const order = decodeCashbackJson<OrderSnapshot>(row.snapshot);
      const state = decodeCashbackJson<CashbackOrderState>(row.state);
      return {
        number: row.number,
        currency: order.currency,
        earnMinor: cashbackEarnMinor(order, state.original, row.refund ? JSON.parse(row.refund) : undefined),
      };
    }),
    cursor: rows.length > 10 ? String(rows[9].number) : undefined,
  };
}
