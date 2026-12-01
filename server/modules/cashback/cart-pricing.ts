import { cartTotals } from "../../../src/shared/cart-totals";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { CashbackAccount, CashbackProgram, CashbackSelection } from "../../../src/shared/contracts/cashback";
import { addMinor } from "../../../src/shared/money";
import type { CartSource } from "../cart/quote";
import { currentSelection } from "../fulfillment/current-selection";
import { checkFulfillment, parseSelection, resolveFulfillment } from "../fulfillment/service";
import { type PromoSelection, pricePromoCart } from "../promo/cart";
import { deliveryContextFor } from "../promo/delivery-calculation";
import { calculateCashback } from "./calculate";

export type CartCashbackState = {
  program: CashbackProgram | null;
  account: CashbackAccount | null;
  saved: { selection: CashbackSelection; accepted: string } | null;
  fulfillment?: string | null;
  receiving?: string | null;
};
export function cashbackFingerprint(cart: Cart) {
  const q = cart.cashback;
  return JSON.stringify([
    q?.programRevision,
    q?.spendMinor,
    q?.earnMinor,
    cart.totalMinor,
    cart.delivery?.feeMinor,
    q?.units,
  ]);
}

export function priceCart(
  storage: DurableObjectStorage,
  subject: string,
  source: CartSource,
  cart: Cart,
  codes: PromoSelection,
  hasAutomatic: boolean,
  state: CartCashbackState,
): Cart {
  const selection = state.saved?.selection ?? { mode: "earn", amountMinor: null, withoutDiscounts: false };
  const without = !!source.cashback && state.program?.status === "active" && selection.withoutDiscounts;
  const settings =
    state.program?.published && state.fulfillment ? resolveFulfillment(state.fulfillment, source.maps ?? true) : null;
  const receiving = settings ? currentSelection(parseSelection(state.receiving ?? null), settings).receiving : null;
  const deliveryContext =
    source.deliveryContext ??
    (settings && receiving ? deliveryContextFor(checkFulfillment(settings, receiving)) : undefined);
  const input = without
    ? {
        ...cart,
        ...cartTotals(
          cart.lines.map(({ oldPriceMinor, ...line }) => ({ ...line, priceMinor: oldPriceMinor ?? line.priceMinor })),
        ),
      }
    : cart;
  const priced = source.promotions
    ? pricePromoCart(storage, subject, subject.startsWith("telegram:"), input, codes, source.now, hasAutomatic, {
        ...source,
        deliveryContext,
        withoutGoodsDiscounts: without,
      })
    : input;
  if (!source.cashback && state.saved && (selection.mode === "spend" || selection.withoutDiscounts))
    return {
      ...priced,
      review: priced.review ?? {
        beforeMinor: JSON.parse(state.saved.accepted || "[]")[3] ?? priced.totalMinor,
        changes: [],
      },
    };
  if (!source.cashback || !subject.startsWith("telegram:") || !cart.currency || !state.program?.published)
    return priced;
  const program = state.program;
  const terms = program.published;
  if (!terms) return priced;
  const available = state.account?.currency === cart.currency ? state.account.availableMinor : 0;
  const base = calculateCashback(priced, terms, available);
  const spend = selection.mode === "spend";
  const active = program.status === "active";
  const applied = active && spend ? Math.min(selection.amountMinor ?? base.maximumMinor, base.maximumMinor) : 0;
  const cashback =
    applied > 0 ? calculateCashback(priced, terms, available, { ...selection, amountMinor: applied }) : base;
  cashback.status = program.status;
  cashback.programRevision = program.publishedRevision ?? program.revision;
  cashback.accountRevision = state.account?.revision ?? 0;
  cashback.reservedMinor = state.account?.reservedMinor ?? 0;
  cashback.requestedMinor = spend ? (selection.amountMinor ?? base.maximumMinor) : null;
  cashback.withoutDiscounts = without;
  if (!active || spend) cashback.earnMinor = 0;
  const savings = new Map<string, number>();
  for (const unit of cashback.units)
    savings.set(unit.variantId, addMinor(savings.get(unit.variantId) ?? 0, unit.spendMinor));
  const result: Cart = {
    ...priced,
    cashback,
    totalMinor: priced.totalMinor - cashback.spendMinor,
    lines: priced.lines.map((line) => ({
      ...line,
      totalMinor: (line.totalMinor ?? 0) - (savings.get(line.variantId) ?? 0),
    })),
    adjustments: [
      ...priced.adjustments,
      ...(cashback.spendMinor
        ? [
            {
              kind: "cashback",
              sourceId: "cashback",
              sourceRevision: program.publishedRevision ?? program.revision,
              label: "Кэшбэк",
              amount: -cashback.spendMinor,
              allocations: [...savings].map(([variantId, amount]) => ({ variantId, amount })),
            },
          ]
        : []),
    ],
  };
  cashback.needsConfirmation = !!state.saved && state.saved.accepted !== cashbackFingerprint(result);
  return result;
}
