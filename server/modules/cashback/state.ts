import type { CashbackSnapshot } from "../../../src/shared/contracts/cashback";
import type { OrderSnapshot } from "../../../src/shared/contracts/checkout";
import type { SalesRefund } from "../../../src/shared/contracts/seller-order";
import { currencyDigits, percentageMinor, subtractMinor } from "../../../src/shared/money";
import { orderRevenue } from "../seller-sales/revenue";
import { decodeCashbackJson, encodeCashbackJson } from "./encoding";

type RefundBucket = { ids: string[]; moneyMinor: number; spendMinor: number; returnedMinor: number };
export type CashbackOrderState = {
  original: CashbackSnapshot;
  reserved: number;
  spent: number;
  restored: number;
  target: number;
  reduced: number;
  pending: number;
  withheld: number;
  sequence: number;
  removed: string[];
  bonusReturned: string[];
  refunds: Record<string, RefundBucket>;
};
export function readCashbackOrder(storage: DurableObjectStorage, number: number) {
  const row = storage.sql
    .exec<{ customer: string; state: string }>("SELECT customer,state FROM cashback_orders WHERE number=?", number)
    .toArray()[0];
  return row && { customer: row.customer, state: decodeCashbackJson<CashbackOrderState>(row.state) };
}
export function writeCashbackOrder(storage: DurableObjectStorage, number: number, state: CashbackOrderState) {
  storage.sql.exec(
    "UPDATE cashback_orders SET state=?,correction_minor=? WHERE number=?",
    encodeCashbackJson(state),
    state.pending,
    number,
  );
}
export function cashbackSummary(snapshot: CashbackSnapshot, state: CashbackOrderState) {
  Object.assign(snapshot, {
    reservedMinor: state.reserved,
    spentMinor: state.spent,
    restoredMinor: state.restored,
    creditedMinor: state.target,
    correctionMinor: state.pending,
  });
  return snapshot;
}
export function cashbackEarnMinor(order: OrderSnapshot, original: CashbackSnapshot, refund?: SalesRefund) {
  if (original.spendMinor) return 0;
  const revenue = orderRevenue(order, refund);
  return percentageMinor(
    subtractMinor(revenue.revenueMinor, revenue.deliveryMinor),
    original.rateBps,
    10 ** currencyDigits(order.currency),
    "ceil",
  );
}
export function currentCashbackSnapshot(
  storage: DurableObjectStorage,
  number: number,
  order: OrderSnapshot,
  refund?: SalesRefund,
) {
  const snapshot = order.cashback;
  if (!snapshot) return;
  const saved = readCashbackOrder(storage, number);
  return saved
    ? cashbackSummary({ ...snapshot, earnMinor: cashbackEarnMinor(order, saved.state.original, refund) }, saved.state)
    : snapshot;
}
