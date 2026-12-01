import type { CashbackAccount } from "../../../src/shared/contracts/cashback";
import { addMinor, subtractMinor } from "../../../src/shared/money";
import { decodeCashbackJson } from "./encoding";
import { cashbackEvent } from "./ledger";
import { type CashbackOrderState, writeCashbackOrder } from "./state";

function coverCorrections(storage: DurableObjectStorage, customer: string, number: number, amount: number) {
  let remaining = amount;
  // This indexed projection contains only outstanding correction sources; financial history is never scanned.
  while (remaining) {
    const rows = storage.sql
      .exec<{ number: number; state: string }>(
        "SELECT number,state FROM cashback_orders WHERE customer=? AND correction_minor>0 AND number<>? ORDER BY correction_minor,number LIMIT 50",
        customer,
        number,
      )
      .toArray();
    if (!rows.length) break;
    for (const row of rows) {
      const state = decodeCashbackJson<CashbackOrderState>(row.state);
      const covered = Math.min(remaining, state.pending);
      state.pending = subtractMinor(state.pending, covered);
      state.withheld = addMinor(state.withheld, covered);
      remaining = subtractMinor(remaining, covered);
      cashbackEvent(storage, customer, row.number, state, "correction_covered", 0, covered);
      writeCashbackOrder(storage, row.number, state);
      storage.sql.exec(
        "UPDATE orders SET snapshot=json_set(snapshot,'$.cashback.correctionMinor',?),version=version+1 WHERE number=?",
        state.pending,
        row.number,
      );
      if (!remaining) break;
    }
  }
  return subtractMinor(amount, remaining);
}

export function adjustCashbackContribution(
  storage: DurableObjectStorage,
  customer: string,
  number: number,
  state: CashbackOrderState,
  account: CashbackAccount,
  target: number,
) {
  if (target === state.target) return false;
  if (target < state.target) {
    const reduction = subtractMinor(state.target, target);
    const held = Math.min(reduction, account.availableMinor);
    const pending = subtractMinor(reduction, held);
    account.availableMinor = subtractMinor(account.availableMinor, held);
    account.correctionMinor = addMinor(account.correctionMinor, pending);
    state.reduced = addMinor(state.reduced, reduction);
    state.pending = addMinor(state.pending, pending);
    state.withheld = addMinor(state.withheld, held);
    cashbackEvent(storage, customer, number, state, "corrected", -held, pending);
  } else {
    const increase = subtractMinor(target, state.target);
    const reversal = Math.min(increase, state.reduced);
    if (reversal) {
      const cancelled = Math.min(reversal, state.pending);
      const restored = subtractMinor(reversal, cancelled);
      state.pending = subtractMinor(state.pending, cancelled);
      state.withheld = subtractMinor(state.withheld, restored);
      state.reduced = subtractMinor(state.reduced, reversal);
      account.correctionMinor = subtractMinor(account.correctionMinor, cancelled);
      account.availableMinor = addMinor(account.availableMinor, restored);
      cashbackEvent(storage, customer, number, state, "correction_reversed", restored, cancelled);
    }
    const earned = subtractMinor(increase, reversal);
    if (earned) {
      const covered = coverCorrections(storage, customer, number, earned);
      account.correctionMinor = subtractMinor(account.correctionMinor, covered);
      account.availableMinor = addMinor(account.availableMinor, subtractMinor(earned, covered));
      cashbackEvent(storage, customer, number, state, "credited", subtractMinor(earned, covered), covered);
    }
  }
  state.target = target;
  return true;
}
