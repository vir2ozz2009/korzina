import { cartTotals } from "../../../src/shared/cart-totals";
import type { Cart, CartAdjustment, CartLine } from "../../../src/shared/contracts/cart";
import { addMinor, multiplyMinor } from "../../../src/shared/money";
import { favoriteUnitPrice } from "../favorite-product/prices";
import type { assess, Buyer, Candidate, calculatePromo, StandardPricing } from "./calculate";
import { visitFavoriteOptions } from "./favorite-options";
import type { PriceScorer } from "./group-pricing";
import { inScope } from "./group-terms";
import { scopedPositionSubtotal } from "./order-minimum";
import { tieBreak } from "./personal-tie";

// Groups have already claimed their paid and gift units. On the remainder at most one
// basket offer can win. Only units actually participating in it can give up favorite pricing.
export function priceFavoriteRemainder(
  cart: Cart,
  remaining: CartLine[],
  groups: CartAdjustment[],
  offers: Candidate[],
  buyer: Buyer,
  label: Parameters<typeof calculatePromo>[3],
  code: string | undefined,
  standard: StandardPricing,
  assessOffer: typeof assess,
  score: PriceScorer,
  minimumMinor: number,
): Cart {
  const choice = cart.favoriteProduct;
  if (!choice?.activeProductId || !cart.currency) throw new Error("Missing favorite price context");
  const productId = choice.activeProductId;
  const currency = cart.currency;
  const full = cartTotals(cart.lines);
  const units = remaining.flatMap((line) => {
    if (!line.available || line.productId !== choice.activeProductId) return [];
    const paidMinor = favoriteUnitPrice(line.oldPriceMinor ?? line.priceMinor, choice.rateBps, currency);
    return paidMinor < line.priceMinor ? [{ line, paidMinor, saving: line.priceMinor - paidMinor }] : [];
  });
  const counts = new Map(units.map(({ line }) => [line.variantId, line.quantity]));
  let regularPromo: Cart["promo"];
  let best:
    | { cart: Cart; valid: boolean; paid: number; favorite: boolean; usesCode: boolean; winner?: Candidate }
    | undefined;
  function consider(candidates: Candidate[], required?: Candidate) {
    const lines = remaining.flatMap((line) => {
      const quantity = line.quantity - (counts.get(line.variantId) ?? 0);
      return quantity > 0 ? [{ ...line, quantity }] : [];
    });
    const allocations = units.flatMap(({ line, paidMinor, saving }) => {
      const quantity = counts.get(line.variantId) ?? 0;
      return quantity
        ? [
            {
              variantId: line.variantId,
              baseMinor: line.oldPriceMinor ?? line.priceMinor,
              amount: multiplyMinor(quantity, saving),
              units: [{ quantity, paidMinor }],
            },
          ]
        : [];
    });
    const favorite = allocations.length > 0;
    const adjustments: CartAdjustment[] = [...groups];
    if (favorite && choice)
      adjustments.push({
        kind: "favorite_product",
        sourceId: productId,
        productId,
        sourceRevision: choice.programRevision,
        choiceRevision: choice.choiceRevision,
        rateBps: choice.rateBps,
        label: `Любимый товар −${choice.rateBps / 100}%`,
        amount: -addMinor(...allocations.map((a) => a.amount)),
        allocations,
      });
    const priced = standard({ ...cart, lines }, candidates, buyer, label, code, { ...cart, adjustments });
    if (!required) {
      regularPromo = priced.promo;
      const entered = offers.find(
        (candidate) =>
          candidate.terms.kind === "code" && candidate.terms.code === code && candidate.status === "active",
      );
      if (regularPromo?.reason === "scope" && entered && units.some(({ line }) => inScope(entered.terms, line)))
        regularPromo.reason = "regular_price";
    }
    const winner = candidates.find((offer) => offer.id === priced.adjustments[0]?.sourceId);
    if (required && required !== winner) return;
    adjustments.push(...priced.adjustments);
    const totalMinor = full.totalMinor + adjustments.reduce((sum, item) => sum + item.amount, 0);
    const promo =
      required && regularPromo
        ? {
            ...regularPromo,
            reason: regularPromo.reason === "applied" ? ("better_automatic" as const) : regularPromo.reason,
          }
        : priced.promo;
    const result = { ...cart, itemsMinor: full.totalMinor, totalMinor, adjustments, promo };
    const ranked = score(result),
      valid = ranked.valid !== false;
    if (best) {
      if (valid !== best.valid) {
        if (!valid) return;
      } else if (ranked.total !== best.paid) {
        if (ranked.total > best.paid) return;
      } else if (favorite !== best.favorite) {
        if (favorite) return;
      } else if (ranked.usesCode !== best.usesCode) {
        if (ranked.usesCode) return;
      } else if (!winner || !best.winner || tieBreak(winner, best.winner) >= 0) return;
    }
    best = { cart: result, valid, paid: ranked.total, favorite, usesCode: ranked.usesCode, winner };
  }
  consider(offers);
  for (const offer of offers) {
    if (offer.terms.kind !== "automatic" || offer.personal) continue;
    const eligible = assessOffer(
      offer,
      remaining.filter((line) => line.available),
      buyer,
      undefined,
      scopedPositionSubtotal(offer.terms, { ...cart, adjustments: groups }),
    ).lines;
    if (!eligible) continue;
    const groupTotal = full.totalMinor + groups.reduce((sum, item) => sum + item.amount, 0);
    const bestDelivery =
      score({ ...cart, itemsMinor: full.totalMinor, totalMinor: groupTotal, adjustments: groups }).total - groupTotal;
    visitFavoriteOptions(
      units,
      eligible,
      { ...offer.terms, minimumMinor: undefined },
      cart.currency,
      groupTotal,
      counts,
      (lowerBound, minFavorite) => {
        if (!best) return false;
        // Every descendant retains at least this much positional favorite discount.
        // An impossible subtree competes only with other invalid results.
        const couldMeetMinimum = groupTotal - minFavorite >= minimumMinor;
        if (best.valid && !couldMeetMinimum) return true;
        if (!best.valid && couldMeetMinimum) return false;
        const paid = lowerBound + bestDelivery;
        if (paid > best.paid) return true;
        // The zero-favorite extreme was evaluated first. Once the same basket offer
        // already wins, equal-price interior allocations cannot improve its priority.
        return paid === best.paid && best.winner === offer && (!best.favorite || minFavorite > 0);
      },
      () => consider([offer], offer),
    );
  }
  if (!best) throw new Error("Missing priced combination");
  const result = best.cart;
  const savings = new Map<string, number>();
  for (const item of result.adjustments) {
    for (const part of item.allocations ?? [])
      savings.set(part.variantId, (savings.get(part.variantId) ?? 0) + part.amount);
  }
  return {
    ...result,
    lines: full.lines.map((line) => ({ ...line, totalMinor: line.totalMinor - (savings.get(line.variantId) ?? 0) })),
  };
}
