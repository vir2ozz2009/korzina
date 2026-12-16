import type { Cart, CartAdjustment, CartLine } from "../contracts/cart";
import type { PromoStatus, PromoTerms } from "../contracts/promo";
import { addMinor } from "../money";
import { assess } from "./assess";
import type { BundleComponent } from "./bundle-component";
import { positionSubtotal, priceDelivery } from "./delivery-calculation";
import { discountAmount } from "./discount-amount";
import { priceFavoriteRemainder } from "./favorite-pricing";
import { type PriceScorer, priceGroups } from "./group-pricing";
import { priceOfferCart } from "./offer-pricing";
import { calculateStandard } from "./standard-pricing";

export { assess } from "./assess";

export type Candidate = {
  id: string;
  revision: number;
  terms: PromoTerms;
  status: PromoStatus;
  used: number;
  personalUsed: number;
  personal?: {
    source?: "referral" | "regular";
    goal: "next" | "permanent";
    issuedAt: number;
    expiresAt: number | null;
  };
};
export type Buyer = { confirmed: boolean; completed: number; exactUsed: boolean };
export function calculatePromo(
  cart: Cart,
  candidates: Candidate[],
  buyer: Buyer,
  label: (terms: PromoTerms) => string,
  code?: string,
  components?: ReadonlyMap<string, BundleComponent>,
  delivery?: { feeMinor: number | null; applicable: boolean },
  selectedPersonalId?: string,
  minimumMinor = 0,
): Cart {
  if (cart.lines.some((line) => !!line.offer))
    return priceOfferCart(
      cart,
      candidates,
      buyer,
      label,
      code,
      components,
      delivery,
      selectedPersonalId,
      minimumMinor,
      calculatePromo,
    );
  const selected = candidates.find(
    (offer) =>
      offer.id === selectedPersonalId &&
      offer.personal &&
      offer.personal.source !== "regular" &&
      offer.terms.kind === "automatic",
  );
  if (selected && cart.currency) {
    const result = assess(
      selected,
      cart.lines.filter((line) => line.available && line.quantity > 0),
      buyer,
    );
    if (
      "base" in result &&
      result.base !== undefined &&
      result.base > 0 &&
      discountAmount(selected.terms, result.base, cart.currency) > 0
    ) {
      candidates = candidates.filter(
        (offer) => !offer.personal || offer.terms.kind !== "automatic" || offer.id === selected.id,
      );
    }
  }
  const goods = candidates.filter(({ terms }) => !terms.delivery);
  const favorite =
    cart.favoriteProduct?.activeProductId &&
    cart.lines.some((line) => line.productId === cart.favoriteProduct?.activeProductId);
  const competingDelivery =
    delivery?.applicable &&
    candidates.some(
      (candidate) =>
        candidate.terms.delivery &&
        (candidate.terms.kind === "automatic" || candidate.terms.code === code) &&
        "base" in
          assess(
            candidate,
            cart.lines.filter((line) => line.available && line.quantity > 0),
            buyer,
            cart.itemsMinor ?? cart.totalMinor,
          ),
    );
  const score: PriceScorer | undefined =
    favorite || competingDelivery
      ? (value) => {
          const result = priceDelivery(value, candidates, buyer, code, delivery, assess);
          return {
            valid: !favorite || positionSubtotal(value) >= minimumMinor,
            total: addMinor(result.totalMinor, result.delivery?.feeMinor ?? 0),
            usesCode: result.adjustments.some((item) => !!item.code) || !!result.delivery?.benefit?.code,
          };
        }
      : undefined;
  if (score) score.positionIndependent = !minimumMinor && !competingDelivery;
  const finish =
    favorite && score
      ? (source: Cart, lines: CartLine[], groups: CartAdjustment[]) =>
          priceFavoriteRemainder(
            source,
            lines,
            groups,
            goods.filter(({ terms }) => !terms.group),
            buyer,
            label,
            code,
            calculateStandard,
            assess,
            score,
            minimumMinor,
          )
      : undefined;
  return priceDelivery(
    calculateGoods(cart, goods, buyer, label, code, components, score, finish),
    candidates,
    buyer,
    code,
    delivery,
    assess,
  );
}
export { promoLabel } from "./discount-amount";

function calculateGoods(
  cart: Cart,
  candidates: Candidate[],
  buyer: Buyer,
  label: (terms: PromoTerms) => string,
  code?: string,
  components?: ReadonlyMap<string, BundleComponent>,
  score?: PriceScorer,
  finish?: (cart: Cart, lines: CartLine[], groups: CartAdjustment[]) => Cart,
): Cart {
  if (!cart.currency || !candidates.some(({ terms }) => terms.group))
    return finish ? finish(cart, cart.lines, []) : calculateStandard(cart, candidates, buyer, label, code);
  return priceGroups(cart, candidates, buyer, label, code, calculateStandard, assess, components, score, finish);
}
export type StandardPricing = typeof calculateStandard;
