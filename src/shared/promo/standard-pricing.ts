import { cartTotals } from "../cart-totals";
import type { Cart, CartAdjustment, CartLine } from "../contracts/cart";
import type { PromoReason, PromoTerms } from "../contracts/promo";
import { addMinor, allocateMinor, formatMinor, multiplyMinor } from "../money";
import { assess } from "./assess";
import type { Buyer, Candidate } from "./calculate";
import { discountAmount } from "./discount-amount";
import { hintSource, type PromoHint } from "./hint-source";
import { scopedPositionSubtotal } from "./order-minimum";
import { tieBreak } from "./personal-tie";
export function calculateStandard(
  cart: Cart,
  candidates: Candidate[],
  buyer: Buyer,
  label: (terms: PromoTerms) => string,
  code?: string,
  positionCart?: Cart,
): Cart {
  if (!cart.currency) return cart;
  const currency = cart.currency;
  const source = cart.lines.filter((line) => line.available && line.quantity > 0);
  const itemsMinor = cartTotals(cart.lines).totalMinor;
  const promo: NonNullable<Cart["promo"]> = code ? { code, reason: "unknown" } : {};
  const ranked: { offer: Candidate; lines: CartLine[]; amount: number }[] = [];
  const hints: { missingMinor: number; label: string; amount: number; id: string; publicInCart?: boolean }[] = [];
  for (const offer of candidates) {
    const manual = offer.terms.kind === "code";
    if (manual && (!code || code !== offer.terms.code)) continue;
    const result = assess(
      offer,
      source,
      buyer,
      undefined,
      positionCart && scopedPositionSubtotal(offer.terms, positionCart),
    );
    if ("base" in result && result.base !== undefined) {
      const amount = discountAmount(offer.terms, result.base, currency);
      if (amount) ranked.push({ offer, amount, lines: result.lines });
      continue;
    }
    const reason: PromoReason = result.reason;
    if (manual && (promo.reason === "unknown" || offer.status === "active"))
      Object.assign(promo, { reason, missingMinor: result.missingMinor, missingQuantity: result.missingQuantity });
    if (!manual && reason === "telegram" && offer.terms.purchase) promo.telegramHint = true;
    if (reason === "minimum" && result.missingMinor) {
      const amount = discountAmount(offer.terms, offer.terms.minimumMinor ?? 0, currency);
      if (amount)
        hints.push({
          missingMinor: result.missingMinor,
          label:
            offer.terms.discount.type === "percent"
              ? `${offer.terms.discount.value / 100}%`
              : formatMinor(offer.terms.discount.value, currency),
          amount,
          id: offer.id,
          publicInCart: offer.terms.publicInCart,
        });
    }
  }
  const winner = ranked.sort((a, b) => b.amount - a.amount || tieBreak(a.offer, b.offer))[0];
  if (ranked.some(({ offer }) => offer.terms.kind === "code"))
    promo.reason = winner.offer.terms.kind === "code" ? "applied" : "better_automatic";
  const entered = candidates.find(({ terms }) => terms.kind === "code" && terms.code === code);
  if (entered) promo.offerType = entered.terms.group?.type ?? "discount";
  // A percentage competitor can also grow as goods are added. Do not promise a speculative win.
  const hint = hints
    .filter(
      (candidate) =>
        candidate.amount > (winner?.amount ?? 0) &&
        !ranked.some(
          ({ offer }) =>
            offer.terms.discount.type === "percent" &&
            discountAmount(offer.terms, addMinor(itemsMinor, candidate.missingMinor), currency) >= candidate.amount,
        ),
    )
    .sort((a, b) => a.missingMinor - b.missingMinor || b.amount - a.amount || a.id.localeCompare(b.id))[0];
  if (hint)
    promo.hint = {
      missingMinor: hint.missingMinor,
      label: hint.label,
      type: entered?.id === hint.id ? "code" : "discount",
      savingsMinor: hint.amount,
      publicOfferId: hint.publicInCart ? hint.id : undefined,
      [hintSource]: hint.id,
    } satisfies PromoHint as PromoHint;
  const adjustments: CartAdjustment[] = [];
  if (winner) {
    const { offer, amount } = winner;
    const lines = winner.lines.toSorted((a, b) => a.variantId.localeCompare(b.variantId));
    const weights = lines.map((line) => multiplyMinor(line.priceMinor, line.quantity));
    const amounts = allocateMinor(amount, weights);
    adjustments.push({
      kind: "promotion",
      sourceId: offer.id,
      sourceRevision: offer.revision,
      ...(offer.personal?.source && { source: offer.personal.source }),
      label:
        offer.personal?.source === "regular"
          ? "За регулярный заказ"
          : offer.personal
            ? "Личная скидка"
            : label(offer.terms),
      amount: -amount,
      code: offer.terms.code,
      purchase: offer.terms.purchase,
      minimumMinor: offer.terms.minimumMinor,
      allocations: lines.map((line, index) => ({ variantId: line.variantId, amount: amounts[index] })),
    });
  }
  const totals = cartTotals(cart.lines, adjustments);
  const savings = new Map(adjustments[0]?.allocations?.map(({ variantId, amount }) => [variantId, amount]));
  return {
    ...cart,
    ...totals,
    itemsMinor,
    promo,
    lines: totals.lines.map((line) => ({
      ...line,
      totalMinor: line.totalMinor - (savings.get(line.variantId) ?? 0),
    })),
  };
}
