import type { Cart } from "../../../src/shared/contracts/cart";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { addMinor, multiplyMinor } from "../../../src/shared/money";
import { inScope } from "./group-terms";

// The threshold includes paid group/favorite units; only the remainder can receive the order discount.
export function scopedPositionSubtotal(terms: PromoTerms, cart: Cart) {
  const scoped = cart.lines.filter((line) => line.available && line.quantity > 0 && inScope(terms, line));
  const ids = new Set(scoped.map((line) => line.variantId));
  return (
    addMinor(...scoped.map((line) => multiplyMinor(line.priceMinor, line.quantity))) -
    addMinor(
      ...cart.adjustments
        .filter((item) => item.groups || item.kind === "favorite_product")
        .flatMap((item) =>
          (item.allocations ?? []).filter((part) => ids.has(part.variantId)).map((part) => part.amount),
        ),
    )
  );
}
