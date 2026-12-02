import type { Cart } from "../../../src/shared/contracts/cart";
import type {
  CashbackQuote,
  CashbackSelection,
  CashbackTerms,
  CashbackUnit,
} from "../../../src/shared/contracts/cashback";
import { ApiError } from "../../../src/shared/errors";
import { addMinor, allocateMinor, currencyDigits, percentageMinor } from "../../../src/shared/money";

// Group allocations carry ALL participating units, including paid units and zero shares.
// Standard allocations carry the whole actual scope, including zero rounding shares.
function cashbackUnits(cart: Cart): CashbackUnit[] {
  const units: CashbackUnit[] = cart.lines
    .filter((line) => line.available && line.quantity > 0)
    .toSorted((a, b) => a.variantId.localeCompare(b.variantId))
    .flatMap((line) =>
      Array.from({ length: line.quantity }, (_, unitIndex) => ({
        id: `${line.variantId}:${unitIndex}`,
        variantId: line.variantId,
        unitIndex,
        goodsMinor: line.priceMinor,
        spendMinor: 0,
        moneyMinor: line.priceMinor,
        eligible: !line.oldPriceMinor,
      })),
    );
  const grouped = new Set<string>();
  for (const adjustment of cart.adjustments.filter((part) => part.groups || part.kind === "favorite_product")) {
    for (const allocation of adjustment.allocations ?? []) {
      const remaining = units.filter((unit) => unit.variantId === allocation.variantId && !grouped.has(unit.id));
      let index = 0;
      for (const part of allocation.units ?? []) {
        for (let n = 0; n < part.quantity; n++) {
          const unit = remaining[index++];
          if (!unit) throw new ApiError("VALIDATION", "Некорректные доли скидки");
          unit.goodsMinor = part.paidMinor;
          unit.eligible = false;
          if (adjustment.groups) unit.promotionGroup = true;
          else unit.favoriteProduct = true;
          grouped.add(unit.id);
        }
      }
    }
  }
  for (const adjustment of cart.adjustments.filter(
    (part) => !part.groups && part.kind !== "cashback" && part.kind !== "favorite_product",
  )) {
    for (const allocation of adjustment.allocations ?? []) {
      const scoped = units.filter((unit) => unit.variantId === allocation.variantId && !grouped.has(unit.id));
      const shares = allocateMinor(
        allocation.amount,
        scoped.map((unit) => unit.goodsMinor),
      );
      for (const [index, unit] of scoped.entries()) {
        unit.goodsMinor -= shares[index];
        unit.eligible = false;
      }
    }
  }
  for (const unit of units) unit.moneyMinor = unit.goodsMinor;
  return units;
}

export function calculateCashback(
  cart: Cart,
  terms: CashbackTerms,
  availableMinor: number,
  selection: CashbackSelection = { mode: "earn", amountMinor: null, withoutDiscounts: false },
  clampToMaximum = false,
): CashbackQuote {
  const units = cashbackUnits(cart);
  const eligibleMinor = addMinor(...units.filter((unit) => unit.eligible).map((unit) => unit.goodsMinor));
  const step = 10 ** currencyDigits(cart.currency ?? "RUB");
  const maximumMinor = Math.min(percentageMinor(eligibleMinor, terms.limitBps, step), availableMinor, eligibleMinor);
  const requested = selection.mode === "spend" ? (selection.amountMinor ?? maximumMinor) : 0;
  const spendMinor = clampToMaximum ? Math.min(requested, maximumMinor) : requested;
  if (
    !Number.isSafeInteger(spendMinor) ||
    (selection.mode === "spend" &&
      (spendMinor < 0 || (!clampToMaximum && spendMinor === 0) || spendMinor > maximumMinor))
  )
    throw new ApiError("VALIDATION", "Укажите сумму больше 0 и не больше доступного максимума", { maximumMinor });
  const shares = allocateMinor(
    spendMinor,
    units.map((unit) => (unit.eligible ? unit.goodsMinor : 0)),
  );
  for (const [index, unit] of units.entries()) {
    unit.spendMinor = shares[index];
    unit.moneyMinor = unit.goodsMinor - unit.spendMinor;
  }
  return {
    status: "active",
    programRevision: 0,
    accountRevision: 0,
    ...terms,
    availableMinor,
    reservedMinor: 0,
    eligibleMinor,
    maximumMinor,
    spendMinor,
    earnMinor: spendMinor
      ? 0
      : percentageMinor(addMinor(...units.map((unit) => unit.goodsMinor)), terms.rateBps, step, "ceil"),
    requestedMinor: selection.amountMinor,
    withoutDiscounts: selection.withoutDiscounts,
    needsConfirmation: false,
    units,
  };
}
