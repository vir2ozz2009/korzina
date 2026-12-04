import type { OrderSnapshot } from "../../../src/shared/contracts/checkout";
import type { CompositionLine, OrderLine } from "../../../src/shared/contracts/order-changes";
import { orderLineKey } from "../../../src/shared/contracts/order-changes";
import type { SellerOrderCommand } from "../../../src/shared/contracts/seller-order";
import { ApiError } from "../../../src/shared/errors";
import { addMinor, multiplyMinor, subtractMinor } from "../../../src/shared/money";
import type { OrderFinance } from "../checkout/order-refund";
import { orderRevenue } from "../seller-sales/revenue";
import { restoredCashbackUnits } from "./lifecycle";
import { type CashbackOrderState, readCashbackOrder, writeCashbackOrder } from "./state";

function activeUnits(state: CashbackOrderState, line: OrderLine) {
  const removed = new Set(state.removed);
  return orderLineKey(line) === line.variantId
    ? state.original.units.filter((unit) => unit.variantId === line.variantId && !removed.has(unit.id))
    : [];
}
function retainedUnits(state: CashbackOrderState, line: OrderLine, quantity: number) {
  // Match the composition policy: keep ordinary units first, then the paid units of promotion groups.
  return activeUnits(state, line)
    .toSorted(
      (a, b) =>
        Number(!!(a.promotionGroup || a.favoriteProduct)) - Number(!!(b.promotionGroup || b.favoriteProduct)) ||
        b.goodsMinor - a.goodsMinor ||
        a.unitIndex - b.unitIndex,
    )
    .slice(0, quantity);
}
export function cashbackDecrease(storage: DurableObjectStorage, number: number, before: OrderLine, quantity: number) {
  const saved = readCashbackOrder(storage, number);
  if (!saved || !activeUnits(saved.state, before).length) return;
  const ordinary = Math.max(0, before.quantity - activeUnits(saved.state, before).length);
  return addMinor(
    multiplyMinor(before.priceMinor, Math.min(quantity, ordinary)),
    ...retainedUnits(saved.state, before, Math.max(0, quantity - ordinary)).map(({ moneyMinor }) => moneyMinor),
  );
}
function removedByComposition(state: CashbackOrderState, changes: readonly CompositionLine[]) {
  const removed = new Set(state.removed);
  for (const change of changes) {
    if (!change.before || change.kind === "increase") continue;
    const ordinary = Math.max(0, change.before.quantity - activeUnits(state, change.before).length);
    const retained =
      change.kind === "decrease" && change.after
        ? new Set(
            retainedUnits(state, change.before, Math.max(0, change.after.quantity - ordinary)).map(({ id }) => id),
          )
        : new Set<string>();
    for (const unit of activeUnits(state, change.before)) if (!retained.has(unit.id)) removed.add(unit.id);
  }
  return removed;
}
export function compositionPointsReturn(
  storage: DurableObjectStorage,
  number: number,
  changes: readonly CompositionLine[],
) {
  const saved = readCashbackOrder(storage, number);
  if (!saved) return 0;
  const restored = restoredCashbackUnits(saved.state);
  const removed = removedByComposition(saved.state, changes);
  return addMinor(
    ...saved.state.original.units
      .filter((unit) => removed.has(unit.id) && !saved.state.removed.includes(unit.id))
      .map((unit) => subtractMinor(unit.spendMinor, restored.get(unit.id) ?? 0)),
  );
}
export function removeCompositionCashback(
  storage: DurableObjectStorage,
  number: number,
  changes: readonly CompositionLine[],
) {
  const saved = readCashbackOrder(storage, number);
  if (!saved) return;
  const { state } = saved;
  const removed = removedByComposition(state, changes);
  if (removed.size === state.removed.length) return;
  state.removed = [...removed];
  writeCashbackOrder(storage, number, state);
}

function applyMoneyRefund(
  state: CashbackOrderState,
  snapshot: OrderSnapshot,
  previous: OrderFinance,
  finance: OrderFinance,
) {
  const before = orderRevenue(snapshot, previous.salesRefund);
  const after = orderRevenue(snapshot, finance.salesRefund);
  for (const [index, line] of snapshot.lines.entries()) {
    const amount = subtractMinor(before.lines[index].revenueMinor, after.lines[index].revenueMinor);
    if (!amount) continue;
    const units = activeUnits(state, line);
    const spendMinor = addMinor(...units.map(({ spendMinor }) => spendMinor));
    const moneyMinor = addMinor(...units.map(({ moneyMinor }) => moneyMinor));
    if (!spendMinor || !moneyMinor) continue;
    const ids = units.map(({ id }) => id);
    const key = line.variantId;
    const bucket = state.refunds[key] ?? { ids, spendMinor, moneyMinor, returnedMinor: 0 };
    bucket.returnedMinor = addMinor(bucket.returnedMinor, amount);
    if (bucket.returnedMinor > bucket.moneyMinor)
      throw new ApiError("VALIDATION", "Возврат превышает исходную денежную долю");
    state.refunds[key] = bucket;
  }
}
export function recordCashbackMoneyRefund(
  storage: DurableObjectStorage,
  number: number,
  snapshot: OrderSnapshot,
  previous: OrderFinance,
  finance: OrderFinance,
) {
  if (!snapshot.cashback || previous.salesRefund === finance.salesRefund) return;
  const saved = readCashbackOrder(storage, number);
  if (!saved) return;
  applyMoneyRefund(saved.state, snapshot, previous, finance);
  writeCashbackOrder(storage, number, saved.state);
}
export function previewCashbackMoneyRefund(
  storage: DurableObjectStorage,
  number: number,
  snapshot: OrderSnapshot,
  previous: OrderFinance,
  finance: OrderFinance,
) {
  const saved = readCashbackOrder(storage, number);
  if (!saved) return 0;
  const before = addMinor(...restoredCashbackUnits(saved.state).values());
  applyMoneyRefund(saved.state, snapshot, previous, finance);
  return subtractMinor(addMinor(...restoredCashbackUnits(saved.state).values()), before);
}

export function cashbackReturnUnits(storage: DurableObjectStorage, number: number) {
  const saved = readCashbackOrder(storage, number);
  if (!saved) return [];
  const returned = restoredCashbackUnits(saved.state);
  return saved.state.original.units
    .filter((unit) => unit.moneyMinor === 0 && unit.spendMinor > 0 && (returned.get(unit.id) ?? 0) < unit.spendMinor)
    .map(({ id, variantId, unitIndex, spendMinor }) => ({ id, variantId, unitIndex, spendMinor }));
}
export function returnCashbackOnly(
  storage: DurableObjectStorage,
  number: number,
  stage: string,
  input: Extract<SellerOrderCommand, { action: "returnCashback" }>,
) {
  if (stage !== "completed") throw new ApiError("INVALID_TRANSITION", "Возврат доступен для выполненного заказа");
  const saved = readCashbackOrder(storage, number);
  const available = new Set(cashbackReturnUnits(storage, number).map(({ id }) => id));
  if (!saved || new Set(input.unitIds).size !== input.unitIds.length || input.unitIds.some((id) => !available.has(id)))
    throw new ApiError("VALIDATION", "Бонусная доля уже возвращена или недоступна");
  saved.state.bonusReturned.push(...input.unitIds);
  writeCashbackOrder(storage, number, saved.state);
}

export function refreshCompositionCashback(storage: DurableObjectStorage, number: number, snapshot: OrderSnapshot) {
  if (!snapshot.cashback?.spendMinor) return;
  const saved = readCashbackOrder(storage, number);
  if (!saved) return;
  const removed = new Set(saved.state.removed);
  const allocations = new Map<string, number>();
  for (const unit of saved.state.original.units) {
    if (!removed.has(unit.id))
      allocations.set(unit.variantId, addMinor(allocations.get(unit.variantId) ?? 0, unit.spendMinor));
  }
  const spending = addMinor(...allocations.values());
  snapshot.adjustments = snapshot.adjustments?.map((part) =>
    part.kind !== "cashback"
      ? part
      : {
          ...part,
          amount: -spending,
          allocations: [...allocations].map(([variantId, amount]) => ({ variantId, amount })),
        },
  );
  snapshot.itemsBeforeDiscountMinor = addMinor(
    spending,
    ...snapshot.lines.map((line) => addMinor(line.totalMinor, line.promoSavingsMinor ?? 0)),
  );
}
