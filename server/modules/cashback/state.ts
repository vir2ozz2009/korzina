import type { CashbackSnapshot } from "../../../src/shared/contracts/cashback";
import { decodeCashbackJson, encodeCashbackJson } from "./encoding";

export type RefundBucket = { ids: string[]; moneyMinor: number; spendMinor: number; returnedMinor: number };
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
export function currentCashbackSnapshot(storage: DurableObjectStorage, number: number, snapshot?: CashbackSnapshot) {
  if (!snapshot) return;
  const saved = readCashbackOrder(storage, number);
  return saved ? cashbackSummary({ ...snapshot }, saved.state) : snapshot;
}
