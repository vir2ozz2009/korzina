import type { Cart, CartLine } from "../../../src/shared/contracts/cart";
import { currencyDigits, percentageMinor, roundMinor, subtractMinor } from "../../../src/shared/money";

export function favoriteUnitPrice(baseMinor: number, rateBps: number, currency: string) {
  const unit = 10 ** currencyDigits(currency);
  const minorDiscount = percentageMinor(baseMinor, rateBps, 1, "ceil");
  const discount =
    minorDiscount > roundMinor(baseMinor, unit, "floor") ? baseMinor : roundMinor(minorDiscount, unit, "ceil");
  return subtractMinor(baseMinor, discount);
}

// Offer selectors use the same regular-price eligibility as the calculator. The saved
// personal/code selection lives separately and survives changes in today's product price.
export function regularOfferLines(cart: Cart): CartLine[] {
  const claimed = new Map<string, number>();
  for (const item of cart.adjustments.filter((item) => item.groups))
    for (const part of item.allocations ?? [])
      claimed.set(
        part.variantId,
        (claimed.get(part.variantId) ?? 0) + (part.units ?? []).reduce((sum, unit) => sum + unit.quantity, 0),
      );
  const lines = cart.lines.flatMap((line) => {
    const quantity = line.quantity - (claimed.get(line.variantId) ?? 0);
    return quantity > 0 ? [{ ...line, quantity }] : [];
  });
  const choice = cart.favoriteProduct;
  if (!choice?.activeProductId || !cart.currency) return lines;
  const currency = cart.currency;
  return lines.map((line) =>
    line.productId === choice.activeProductId &&
    !line.oldPriceMinor &&
    favoriteUnitPrice(line.priceMinor, choice.rateBps, currency) < line.priceMinor
      ? { ...line, oldPriceMinor: line.priceMinor }
      : line,
  );
}
