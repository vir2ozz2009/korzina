import type { Cart } from "../../../src/shared/contracts/cart";
import { type DeliveryPrice, hintSource, type PromoHint } from "../../../src/shared/promo/hint-source";
import { regularOfferLines } from "../favorite-product/prices";
import { assess, type Buyer, type Candidate } from "./calculate";
import { type DeliveryContext, positionSubtotal } from "./delivery-calculation";
import { discountAmount } from "./discount-amount";
import { scopedPositionSubtotal } from "./order-minimum";

// The pricing read already fetched these offers. No per-code SQL or second cart request.
export function cartCodeOffers(
  cart: Cart,
  candidates: Candidate[],
  buyer: Buyer,
  delivery?: DeliveryContext,
  cursor?: string,
) {
  const lines = regularOfferLines(cart).filter((line) => line.available && line.quantity > 0);
  const seen = new Set<string>();
  const items = candidates
    .flatMap((offer) => {
      const { terms } = offer;
      if (
        terms.kind !== "code" ||
        !terms.code ||
        terms.group ||
        (!terms.publicInCart && !offer.personal) ||
        seen.has(terms.code) ||
        !cart.currency
      )
        return [];
      if (terms.delivery && (!delivery?.applicable || delivery.feeMinor === 0)) return [];
      const result = assess(
        offer,
        lines,
        buyer,
        terms.delivery ? positionSubtotal(cart) : undefined,
        terms.delivery ? undefined : scopedPositionSubtotal(terms, cart),
      );
      if (result.reason && result.reason !== "minimum") return [];
      const base = "base" in result ? result.base : (terms.minimumMinor ?? 0);
      const savingsMinor = terms.delivery
        ? (delivery?.feeMinor ?? null)
        : discountAmount(terms, base ?? 0, cart.currency);
      if (savingsMinor === 0) return [];
      seen.add(terms.code);
      return [
        { id: offer.id, terms, applicableNow: !result.reason, missingMinor: result.missingMinor ?? 0, savingsMinor },
      ];
    })
    .sort(
      (a, b) =>
        Number(b.applicableNow) - Number(a.applicableNow) ||
        (a.applicableNow
          ? a.savingsMinor === null
            ? b.savingsMinor === null
              ? 0
              : 1
            : b.savingsMinor === null
              ? -1
              : b.savingsMinor - a.savingsMinor
          : a.missingMinor - b.missingMinor),
    );
  const [revision, offset] = cursor?.split(":").map(Number) ?? [];
  const start =
    revision === cart.revision && Number.isSafeInteger(offset) && offset > 0 ? Math.min(offset, items.length) : 0;
  return {
    items: items.slice(start, start + 50),
    applicableCount: items.filter((item) => item.applicableNow).length,
    nextCursor: start + 50 < items.length ? `${cart.revision}:${start + 50}` : undefined,
  };
}

export function cartPromoPresentation(
  priced: Cart,
  pricingCart: Cart,
  candidates: Candidate[],
  buyer: Buyer,
  delivery?: DeliveryContext,
  source?: { withoutGoodsDiscounts?: boolean; codesCursor?: string },
) {
  if (priced.promo && source?.withoutGoodsDiscounts !== true)
    priced.promo.codes = cartCodeOffers(pricingCart, candidates, buyer, delivery, source?.codesCursor);
  if (priced.promo?.hint && priced.promo.hint.type === undefined) priced.promo.hint.type = "discount";
  const deliveryMissing = priced.delivery?.missingMinor;
  if (
    deliveryMissing &&
    (!priced.promo?.hint ||
      deliveryMissing < priced.promo.hint.missingMinor ||
      (deliveryMissing === priced.promo.hint.missingMinor &&
        (delivery?.feeMinor ?? 0) > (priced.promo.hint.savingsMinor ?? 0)))
  )
    priced.promo = {
      ...priced.promo,
      hint: {
        type: "delivery",
        missingMinor: deliveryMissing,
        label: "Бесплатная доставка",
        savingsMinor: delivery?.feeMinor ?? null,
        [hintSource]: (priced.delivery as DeliveryPrice | undefined)?.[hintSource],
      } satisfies PromoHint as PromoHint,
    };
}

export const automaticPromoWhere = (now: number | string) =>
  `p.state='published' AND (p.kind='automatic' OR
    (p.kind='code' AND json_extract(p.terms,'$.publicInCart')=1))
    AND (p.ends_at IS NULL OR p.ends_at>${now})`;
