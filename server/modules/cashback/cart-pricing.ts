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
import { encodeCashbackJson } from "./encoding";

export type CartCashbackState = {
  program: CashbackProgram | null;
  account: CashbackAccount | null;
  saved: { selection: CashbackSelection; accepted: string } | null;
  fulfillment?: string | null;
  favoriteDelivery?: boolean;
  receiving?: string | null;
};
export function cashbackFingerprint(cart: Cart) {
  const q = cart.cashback;
  return encodeCashbackJson({
    favoriteProduct: cart.favoriteProduct,
    programRevision: q?.programRevision,
    spendMinor: q?.spendMinor,
    earnMinor: q?.earnMinor,
    totalMinor: cart.totalMinor,
    deliveryMinor: cart.delivery?.feeMinor,
    units: q?.units,
  });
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
    (state.program?.published || state.favoriteDelivery) && state.fulfillment
      ? resolveFulfillment(state.fulfillment, source.maps ?? true)
      : null;
  const receiving = settings ? currentSelection(parseSelection(state.receiving ?? null), settings).receiving : null;
  const deliveryContext =
    source.deliveryContext ??
    (settings && receiving ? deliveryContextFor(checkFulfillment(settings, receiving)) : undefined);
  const input = without
    ? {
        ...cart,
        ...cartTotals(
          cart.lines.map(({ oldPriceMinor, ...line }) => ({
            ...line,
            ...(oldPriceMinor && { catalogPriceMinor: line.priceMinor }),
            priceMinor: oldPriceMinor ?? line.priceMinor,
          })),
        ),
      }
    : cart;
  const priced =
    source.promotions || (input.favoriteProduct && !without) || (state.favoriteDelivery && deliveryContext?.applicable)
      ? pricePromoCart(
          storage,
          subject,
          subject.startsWith("telegram:"),
          input,
          source.promotions ? codes : { code: null, alternative: null },
          source.now,
          hasAutomatic,
          {
            ...source,
            deliveryContext,
            withoutGoodsDiscounts: without,
          },
        )
      : input;
  if (!source.cashback && state.saved && (selection.mode === "spend" || selection.withoutDiscounts))
    return {
      ...priced,
      review: priced.review ?? {
        beforeMinor: JSON.parse(state.saved.accepted || "{}").totalMinor ?? priced.totalMinor,
        changes: [],
      },
    };
  if (!source.cashback || !subject.startsWith("telegram:") || !cart.currency || !state.program?.published)
    return priced;
  const program = state.program;
  const terms = program.published;
  if (!terms) return priced;
  const available = state.account?.currency === cart.currency ? state.account.availableMinor : 0;
  const spend = selection.mode === "spend";
  const active = program.status === "active";
  const cashback = calculateCashback(
    priced,
    terms,
    available,
    active ? selection : { ...selection, mode: "earn" },
    true,
  );
  cashback.status = program.status;
  cashback.programRevision = program.publishedRevision ?? program.revision;
  cashback.accountRevision = state.account?.revision ?? 0;
  cashback.reservedMinor = state.account?.reservedMinor ?? 0;
  cashback.requestedMinor = spend ? (selection.amountMinor ?? cashback.maximumMinor) : null;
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
