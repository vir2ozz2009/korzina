import type { Cart } from "../../../src/shared/contracts/cart";
import { regularOfferLines } from "../favorite-product/prices";
import { assess } from "../promo/calculate";
import { promoContext } from "../promo/cart";
import { discountAmount } from "../promo/discount-amount";
import { scopedPositionSubtotal } from "../promo/order-minimum";

export function personalCartOffers(storage: DurableObjectStorage, subject: string, cart: Cart, now: number) {
  if (!subject.startsWith("telegram:") || !cart.currency) return [];
  const { candidates, buyer } = promoContext(storage, subject, true, { code: null, alternative: null }, now);
  const lines = regularOfferLines(cart).filter((line) => line.available && line.quantity > 0);
  return candidates.flatMap((candidate) => {
    if (
      !candidate.personal ||
      candidate.personal.source === "regular" ||
      candidate.terms.kind !== "automatic" ||
      candidate.status !== "active"
    )
      return [];
    const result = assess(candidate, lines, buyer, undefined, scopedPositionSubtotal(candidate.terms, cart));
    if ("reason" in result && ["limit", "personal_limit"].includes(result.reason ?? "")) return [];
    return [
      {
        id: candidate.id,
        ...(candidate.personal.source ? { source: candidate.personal.source } : {}),
        discount: candidate.terms.discount,
        scope: candidate.terms.scope,
        minimumMinor: candidate.terms.minimumMinor ?? 0,
        expiresAt: candidate.personal.expiresAt,
        savingsMinor:
          "base" in result && result.base !== undefined
            ? discountAmount(candidate.terms, result.base, cart.currency as string)
            : 0,
        reason: "reason" in result ? result.reason : null,
      },
    ];
  });
}
