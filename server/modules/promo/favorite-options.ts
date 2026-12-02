import type { CartLine } from "../../../src/shared/contracts/cart";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { currencyDigits } from "../../../src/shared/money";
import { discountAmount } from "./discount-amount";

type Unit = { line: CartLine; saving: number };
type Bucket = { units: Unit[]; price: number; saving: number; low: number; high: number };

// Assign equivalent units together by COUNT, retaining a deterministic SKU allocation.
// All candidates of this search use one particular automatic basket offer on the complement.
export function visitFavoriteOptions(
  units: Unit[],
  eligible: CartLine[],
  terms: PromoTerms,
  currency: string,
  baseCost: number,
  counts: Map<string, number>,
  canPrune: (lowerBound: number, minimumFavorite: number) => boolean,
  consider: () => void,
) {
  const bucketsByPrice = new Map<string, Bucket>();
  let fixedFavorite = 0;
  let fullBase = 0;
  let fullQty = 0;
  const scope = new Set(eligible);
  for (const line of eligible) {
    fullBase += line.priceMinor * line.quantity;
    fullQty += line.quantity;
  }
  for (const unit of units) {
    if (!scope.has(unit.line)) {
      fixedFavorite += unit.saving * unit.line.quantity;
      continue;
    }
    const { priceMinor: price, quantity } = unit.line,
      key = JSON.stringify([price, unit.saving]);
    const bucket = bucketsByPrice.get(key) ?? { units: [], price, saving: unit.saving, low: 0, high: 0 };
    bucket.units.push(unit);
    bucket.high += quantity;
    bucketsByPrice.set(key, bucket);
  }
  const buckets = [...bucketsByPrice.values()];
  if (!buckets.length) return;
  const rate = BigInt(terms.discount.type === "percent" ? terms.discount.value : 0);
  const step = BigInt(10 ** currencyDigits(currency));
  const denominator = 10000n;
  const integral = [...scope].every((line) => (BigInt(line.priceMinor) * rate) % (denominator * step) === 0n);
  function evaluate() {
    for (const bucket of buckets) {
      let quantity = bucket.low;
      for (const { line } of bucket.units) {
        const kept = Math.min(quantity, line.quantity);
        counts.set(line.variantId, kept);
        quantity -= kept;
      }
    }
    consider();
  }
  evaluate(); // The non-favorite tie winner, if permitted by this offer's scope.
  function search() {
    let maxBase = fullBase,
      maxQty = fullQty,
      maxFavorite = fixedFavorite,
      minFavorite = fixedFavorite;
    let linear = BigInt(fullBase) * rate + BigInt(fixedFavorite) * denominator;
    let split: Bucket | undefined;
    for (const bucket of buckets) {
      const { low, high, saving, price } = bucket;
      maxBase -= low * price;
      maxQty -= low;
      maxFavorite += high * saving;
      minFavorite += low * saving;
      const slope = BigInt(saving) * denominator - BigInt(price) * rate;
      linear += BigInt(slope >= 0n ? high : low) * slope;
      if (high > low && (!split || high - low > split.high - split.low)) split = bucket;
    }
    if (maxBase < (terms.minimumMinor ?? 0) || maxQty < (terms.minimumQuantity ?? 0)) return;
    // Independent maxima bound even capped/fixed discounts. For percentages a second bound
    // gives each free unit the larger marginal benefit plus at most one basket rounding step.
    let upper = maxFavorite + discountAmount(terms, maxBase, currency);
    if (terms.discount.type === "percent") {
      const rounded = linear + (integral ? 0n : step * denominator - 1n);
      upper = Math.min(upper, Number(rounded / denominator));
    }
    if (canPrune(baseCost - upper, minFavorite)) return;
    if (!split) {
      evaluate();
      return;
    }
    const { low, high } = split,
      middle = Math.floor((low + high) / 2);
    split.high = middle;
    search();
    split.high = high;
    split.low = middle + 1;
    search();
    split.low = low;
  }
  search();
  for (const { line } of units) counts.set(line.variantId, line.quantity);
}
