import type { OrderStage } from "../../../src/shared/contracts/buyer-order";
import type { OrderSnapshot } from "../../../src/shared/contracts/checkout";
import {
  addMinor,
  allocateMinor,
  currencyDigits,
  percentageMinor,
  proportionMinor,
  subtractMinor,
} from "../../../src/shared/money";
import type { OrderFinance } from "../checkout/order-refund";
import { orderRevenue } from "../seller-sales/revenue";
import { adjustCashbackContribution } from "./contribution";
import { cashbackEvent, readCashbackAccount, saveCashbackAccount } from "./ledger";
import { type CashbackOrderState, cashbackSummary, readCashbackOrder, writeCashbackOrder } from "./state";

export function restoredCashbackUnits(state: CashbackOrderState) {
  const restored = new Map(state.original.units.map(({ id }) => [id, 0]));
  const original = new Map(state.original.units.map((unit) => [unit.id, unit]));
  for (const bucket of Object.values(state.refunds)) {
    const target = proportionMinor(
      bucket.spendMinor,
      Math.min(bucket.moneyMinor, bucket.returnedMinor),
      bucket.moneyMinor,
    );
    const parts = allocateMinor(
      target,
      bucket.ids.map((id) => original.get(id)?.spendMinor ?? 0),
    );
    for (const [i, id] of bucket.ids.entries()) restored.set(id, addMinor(restored.get(id) ?? 0, parts[i]));
  }
  const full = new Set([...state.removed, ...state.bonusReturned]);
  for (const unit of state.original.units)
    restored.set(unit.id, full.has(unit.id) ? unit.spendMinor : Math.min(unit.spendMinor, restored.get(unit.id) ?? 0));
  return restored;
}

// All callers run this before writing the order, inside its existing transaction.
export function syncCashbackOrder(
  storage: DurableObjectStorage,
  row: { number: number; customer: string },
  snapshot: OrderSnapshot,
  finance: OrderFinance,
  stage: OrderStage,
) {
  if (!snapshot.cashback) return;
  const saved = readCashbackOrder(storage, row.number);
  if (!saved) throw new Error("Cashback order has no financial snapshot");
  const { state, customer } = saved;
  if (customer !== row.customer) throw new Error("Cashback customer mismatch");
  const original = state.original;
  const account = readCashbackAccount(storage, customer, snapshot.currency);
  const restored = stage === "cancelled" ? original.spendMinor : addMinor(...restoredCashbackUnits(state).values());
  const remaining = subtractMinor(original.spendMinor, restored);
  const reserved = stage === "completed" || stage === "cancelled" ? 0 : remaining;
  const spent = stage === "completed" ? remaining : 0;
  let changed = false;
  if (restored > state.restored) {
    const released = subtractMinor(restored, state.restored);
    account.availableMinor = addMinor(account.availableMinor, released);
    cashbackEvent(storage, customer, row.number, state, state.reserved ? "released" : "restored", released);
    changed = true;
  }
  if (reserved !== state.reserved || spent !== state.spent) {
    account.reservedMinor =
      reserved > state.reserved
        ? addMinor(account.reservedMinor, subtractMinor(reserved, state.reserved))
        : subtractMinor(account.reservedMinor, subtractMinor(state.reserved, reserved));
    if (spent > state.spent)
      cashbackEvent(storage, customer, row.number, state, "spent", subtractMinor(spent, state.spent));
    else if (reserved > state.reserved)
      cashbackEvent(storage, customer, row.number, state, "reserved_again", subtractMinor(reserved, state.reserved));
    changed = true;
  }
  state.restored = restored;
  state.reserved = reserved;
  state.spent = spent;
  const revenue = orderRevenue(snapshot, finance.salesRefund);
  const realPaid = subtractMinor(finance.paidMinor, finance.returnedMinor);
  const unresolvedDelivery =
    snapshot.fulfillment.mode === "delivery" &&
    snapshot.fulfillment.payee === "shop" &&
    snapshot.fulfillment.tariff === "after_order" &&
    !finance.deliveryAssigned;
  const target =
    !original.spendMinor && stage === "completed" && !unresolvedDelivery && realPaid >= revenue.revenueMinor
      ? percentageMinor(
          subtractMinor(revenue.revenueMinor, revenue.deliveryMinor),
          original.rateBps,
          10 ** currencyDigits(snapshot.currency),
          "ceil",
        )
      : 0;
  changed = adjustCashbackContribution(storage, customer, row.number, state, account, target) || changed;
  if (changed) {
    saveCashbackAccount(storage, customer, account);
    writeCashbackOrder(storage, row.number, state);
  }
  cashbackSummary(snapshot.cashback, state);
}
