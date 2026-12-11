import type { Cart, CartCommandInput } from "../../../src/shared/contracts/cart";
import { ApiError } from "../../../src/shared/errors";
import { addMinor } from "../../../src/shared/money";
import type { CartSource } from "../cart/quote";
import { calculateCashback } from "./calculate";
import { type CartCashbackState, cashbackFingerprint } from "./cart-pricing";

type CashInput = Extract<CartCommandInput, { cashback: unknown } | { cashbackCompare: true }>;
export function changeCashbackCart(
  storage: DurableObjectStorage,
  subject: string,
  source: CartSource,
  cart: Cart,
  state: CartCashbackState,
  input: CashInput,
  price: (cart: Cart) => Cart,
  persist: (storage: DurableObjectStorage, subject: string, cart: Cart) => void,
) {
  if (!subject.startsWith("telegram:")) throw new ApiError("FORBIDDEN", "Кэшбэк недоступен");
  if ("cashback" in input && input.cashback.mode === "earn" && (!source.cashback || !state.program?.published)) {
    state.saved = null;
    storage.sql.exec("UPDATE carts SET cashback_selection=NULL WHERE customer=?", subject);
    const next = price({ ...cart, cashbackUnavailable: undefined, revision: cart.revision + 1 });
    persist(storage, subject, next);
    return next;
  }
  if (!source.cashback) throw new ApiError("FORBIDDEN", "Кэшбэк недоступен");
  if (!state.program?.published) throw new ApiError("VALIDATION", "Программа ещё не опубликована");
  if ("cashbackCompare" in input) {
    const normal = price(cart);
    const saved = state.saved;
    state.saved = { selection: { mode: "earn", amountMinor: null, withoutDiscounts: true }, accepted: "" };
    const alternate = price(cart);
    const q = alternate.cashback;
    if (q?.maximumMinor) {
      state.saved.selection = { mode: "spend", amountMinor: q.maximumMinor, withoutDiscounts: true };
    }
    const candidate = price(cart);
    if (candidate.cashback) candidate.cashback.needsConfirmation = false;
    state.saved = saved;
    const favoriteQuantities = new Map(
      normal.adjustments
        .find((a) => a.kind === "favorite_product")
        ?.allocations?.map((part) => [part.variantId, part.units?.reduce((sum, u) => sum + u.quantity, 0) ?? 0]),
    );
    return {
      ...normal,
      cashbackAlternative: {
        cart: candidate,
        beforeMinor: addMinor(normal.totalMinor, normal.delivery?.feeMinor ?? 0),
        afterMinor: addMinor(candidate.totalMinor, candidate.delivery?.feeMinor ?? 0),
        deliveryUnknown:
          normal.delivery?.feeMinor === null || candidate.delivery?.feeMinor === null || !state.receiving,
        removedDiscounts: [
          ...normal.adjustments
            .filter((part) => part.kind === "promotion" || part.kind === "favorite_product")
            .map((part) => part.label),
          ...normal.lines
            .filter((line) => line.oldPriceMinor && line.quantity > (favoriteQuantities.get(line.variantId) ?? 0))
            .map((line) => `Акционная цена · ${line.name}`),
        ],
      },
    };
  }
  if (input.cashback.mode === "spend" && state.program.status !== "active")
    throw new ApiError("VALIDATION", "Программа на паузе");
  if (
    input.cashback.withoutDiscounts &&
    !state.saved?.selection.withoutDiscounts &&
    !input.confirmCashback &&
    cart.favoriteProduct?.activeProductId &&
    price(cart).adjustments.some((item) => item.kind === "favorite_product")
  )
    throw new ApiError("VALIDATION", "Сравните варианты и подтвердите снятие любимой скидки");
  state.saved = {
    selection:
      input.cashback.mode === "earn" ? { mode: "earn", amountMinor: null, withoutDiscounts: false } : input.cashback,
    accepted: "",
  };
  const next = { ...cart, revision: cart.revision + 1 };
  const priced = price(next);
  const q = priced.cashback;
  if (!q || !cart.currency) throw new ApiError("VALIDATION", "Кэшбэк недоступен");
  if (input.cashback.mode === "spend") {
    // Commands reject invalid input; only a later quote may clamp an old requested amount.
    calculateCashback(
      { ...priced, adjustments: priced.adjustments.filter((part) => part.kind !== "cashback") },
      state.program.published,
      q.availableMinor,
      { ...input.cashback, amountMinor: input.cashback.amountMinor ?? q.maximumMinor },
    );
    state.saved.selection = { ...input.cashback, amountMinor: input.cashback.amountMinor ?? q.maximumMinor };
  }
  state.saved.accepted = cashbackFingerprint(priced);
  q.needsConfirmation = false;
  persist(storage, subject, next);
  storage.sql.exec("UPDATE carts SET cashback_selection=? WHERE customer=?", JSON.stringify(state.saved), subject);
  return next;
}

export function checkCashbackAccess(subject: string, source: CartSource, input: CartCommandInput) {
  if (
    ("cashbackCompare" in input || ("cashback" in input && input.cashback.mode !== "earn")) &&
    (!source.cashback || !subject.startsWith("telegram:"))
  )
    throw new ApiError("FORBIDDEN", "Кэшбэк недоступен");
}
export function confirmCashbackAvailability(
  storage: DurableObjectStorage,
  subject: string,
  source: CartSource,
  state: CartCashbackState,
  cart: Cart,
): Cart {
  if (source.cashback || !state.saved) return cart;
  state.saved = null;
  storage.sql.exec("UPDATE carts SET cashback_selection=NULL WHERE customer=?", subject);
  return { ...cart, revision: cart.revision + 1 };
}

export function resetCashbackDiscountVariant(storage: DurableObjectStorage, subject: string, state: CartCashbackState) {
  if (!state.saved?.selection.withoutDiscounts) return;
  state.saved.selection.withoutDiscounts = false;
  storage.sql.exec("UPDATE carts SET cashback_selection=? WHERE customer=?", JSON.stringify(state.saved), subject);
}
