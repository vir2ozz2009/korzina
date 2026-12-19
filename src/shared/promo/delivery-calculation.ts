import type { Cart } from "../contracts/cart";
import type { ReceivingAvailability } from "../contracts/receiving";
import { addMinor, subtractMinor } from "../money";
import type { assess as assessOffer, Buyer, Candidate } from "./calculate";
import { type DeliveryPrice, hintSource } from "./hint-source";

export type DeliveryContext = { feeMinor: number | null; applicable: boolean };
export function deliveryContextFor(availability: ReceivingAvailability | null, paused = false): DeliveryContext {
  return availability?.mode === "delivery" && availability.available
    ? { feeMinor: availability.feeMinor, applicable: availability.payee === "shop" && !paused }
    : { feeMinor: 0, applicable: false };
}

// Groups change the price of positions; an order-wide discount does not change this threshold.
export function positionSubtotal(cart: Cart) {
  return subtractMinor(
    cart.itemsMinor ?? cart.totalMinor,
    addMinor(
      ...cart.adjustments.filter((item) => item.groups || item.kind === "favorite_product").map((item) => -item.amount),
    ),
  );
}

export function orderMinimumBase(cart: Cart) {
  return cart.favoriteProduct?.activeProductId &&
    cart.lines.some((line) => line.available && line.productId === cart.favoriteProduct?.activeProductId)
    ? positionSubtotal(cart)
    : (cart.itemsMinor ?? cart.totalMinor);
}

export function priceDelivery(
  cart: Cart,
  candidates: Candidate[],
  buyer: Buyer,
  code: string | undefined,
  delivery: DeliveryContext | undefined,
  assess: typeof assessOffer,
): Cart {
  const entered = code ? candidates.find(({ terms }) => terms.kind === "code" && terms.code === code) : undefined;
  const source = cart.lines.filter((line) => line.available && line.quantity > 0);
  const base = positionSubtotal(cart);
  if (!delivery?.applicable) {
    const result = entered?.terms.delivery ? assess(entered, source, buyer, base) : undefined;
    const reason =
      result &&
      "reason" in result &&
      ["expired", "disabled", "scheduled", "limit", "personal_limit", "purchase_used"].includes(result.reason ?? "")
        ? result.reason
        : "delivery";
    return entered?.terms.delivery ? { ...cart, promo: { ...cart.promo, code, reason, offerType: "delivery" } } : cart;
  }
  const eligible = candidates.filter(
    (offer) => offer.terms.delivery && (offer.terms.kind === "automatic" || offer === entered),
  );
  const applicable: Candidate[] = [];
  let missing: { id: string; minor: number } | undefined;
  let manualReason: ReturnType<typeof assess> | undefined;
  for (const offer of eligible) {
    const result = assess(offer, source, buyer, base);
    if (offer.terms.kind === "code") manualReason = result;
    if ("base" in result) {
      if (delivery.feeMinor !== 0) applicable.push(offer);
    } else if (
      result.reason === "minimum" &&
      result.missingMinor &&
      (!missing || result.missingMinor < missing.minor)
    ) {
      missing = { id: offer.id, minor: result.missingMinor };
    }
  }
  const winner = applicable.sort(
    (a, b) => Number(a.terms.kind === "code") - Number(b.terms.kind === "code") || a.id.localeCompare(b.id),
  )[0];
  const pricedDelivery: DeliveryPrice = {
    baseMinor: delivery.feeMinor,
    feeMinor: winner ? 0 : delivery.feeMinor,
  };
  const result: Cart = { ...cart, delivery: pricedDelivery };
  if (winner)
    pricedDelivery.benefit = {
      offerId: winner.id,
      revision: winner.revision,
      name: winner.terms.name,
      code: winner.terms.code,
      baseMinor: delivery.feeMinor,
      quotedBaseMinor: delivery.feeMinor,
      terms: winner.terms,
      amountMinor: delivery.feeMinor ?? 0,
      state: delivery.feeMinor === null ? "reserved" : "applied",
    };
  else if (missing && delivery.feeMinor !== 0) {
    pricedDelivery.missingMinor = missing.minor;
    pricedDelivery[hintSource] = missing.id;
    pricedDelivery.freeFromMinor = addMinor(base, pricedDelivery.missingMinor);
  }
  if (entered?.terms.delivery)
    result.promo = {
      ...result.promo,
      code,
      offerType: "delivery",
      reason:
        manualReason && "reason" in manualReason
          ? manualReason.reason
          : winner?.id === entered.id
            ? "applied"
            : "better_automatic",
      missingMinor: manualReason && "missingMinor" in manualReason ? manualReason.missingMinor : undefined,
    };
  return result;
}
