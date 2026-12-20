import type { Cart } from "../../../src/shared/contracts/cart";
import type { TopupGoal } from "../../../src/shared/contracts/cart-topup";
import type { Receiving } from "../../../src/shared/contracts/receiving";
import type { Candidate } from "../../../src/shared/promo/calculate";
import { hintSource, type PromoHint, type TopupPricing } from "../../../src/shared/promo/hint-source";
import { orderMinimumBase, positionSubtotal } from "../promo/delivery-calculation";
import { scopedPositionSubtotal } from "../promo/order-minimum";

export function topupOffer(offer: Candidate, code: string | null) {
  return (
    offer.status === "active" &&
    !offer.personal &&
    !offer.terms.group &&
    !offer.terms.minimumQuantity &&
    !!offer.terms.minimumMinor &&
    (offer.terms.kind === "automatic" || (!!code && offer.terms.code === code))
  );
}

export const topupOfferKey = ({ id, revision }: Candidate) => `${id}:${revision}`;

export function topupBase(cart: Cart, kind: TopupGoal["kind"], offer?: Candidate) {
  if (kind === "minimum") return orderMinimumBase(cart);
  if (kind === "discount" && offer) return scopedPositionSubtotal(offer.terms, cart);
  return positionSubtotal(cart);
}

export function topupGoal(
  cart: Cart,
  minimumMinor: number,
  receiving: Receiving | null,
  available: boolean,
  canUsePromotions: boolean,
  pricing?: TopupPricing,
): TopupGoal | null {
  if (!available || !cart.currency || !cart.lines.some((line) => line.available)) return null;
  const minimumBase = orderMinimumBase(cart);
  const validUntil = cart.promo?.nextChangeAt ?? null;
  if (minimumMinor > minimumBase)
    return {
      id: `minimum:${minimumMinor}`,
      kind: "minimum",
      thresholdMinor: minimumMinor,
      baseMinor: minimumBase,
      missingMinor: minimumMinor - minimumBase,
      validUntil,
    };
  if (receiving?.mode !== "delivery" || !receiving.address.trim() || !canUsePromotions || !pricing) return null;
  const hint: PromoHint | undefined = cart.promo?.hint;
  const offer = pricing.candidates.find((item) => item.id === hint?.[hintSource]);
  if (!hint || !offer || !topupOffer(offer, pricing.code)) return null;
  const kind = hint.type === "delivery" ? "delivery" : "discount";
  const thresholdMinor = offer.terms.minimumMinor ?? 0;
  // The pricing result owns the remaining amount, including group and favorite units.
  return {
    id: `${kind}:${topupOfferKey(offer)}`,
    kind,
    thresholdMinor,
    baseMinor: thresholdMinor - hint.missingMinor,
    missingMinor: hint.missingMinor,
    label: hint.label,
    ...(kind === "discount" && { offer: topupOfferKey(offer) }),
    ...(offer.terms.kind === "code" && cart.promo?.code === offer.terms.code && cart.promo?.reason === "minimum"
      ? { matchesCodeMinimum: true }
      : {}),
    validUntil,
  };
}
