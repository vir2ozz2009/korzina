import type { Cart } from "../../../src/shared/contracts/cart";
import { priceCart } from "../cashback/cart-pricing";
import type { DeliveryContext } from "../promo/delivery-calculation";
import { readCartState } from "./cart-state";
import { type CartSource, cartPayable, type SavedQuote, savedQuote } from "./quote";

export function persistCart(storage: DurableObjectStorage, customer: string, cart: Cart) {
  const lines = cart.lines.map(({ variantId, quantity }) => ({ variantId, quantity }));
  storage.sql.exec(
    `INSERT INTO carts(customer,revision,lines,quote,updated_at) VALUES(?,?,?,?,?)
     ON CONFLICT(customer) DO UPDATE SET revision=excluded.revision,lines=excluded.lines,quote=excluded.quote,updated_at=excluded.updated_at,
     regular_selection=CASE WHEN excluded.lines='[]' THEN NULL ELSE carts.regular_selection END`,
    customer,
    cart.revision,
    JSON.stringify(lines),
    JSON.stringify(savedQuote(cart)),
    Date.now(),
  );
}

export function readCart(
  storage: DurableObjectStorage,
  customer: string,
  source: CartSource,
  inTransaction = false,
  previousDelivery?: DeliveryContext,
): Cart {
  const read = () => {
    const state = readCartState(storage, customer, source);
    const price = (cart: Cart, deliveryContext = source.deliveryContext) =>
      priceCart(
        storage,
        customer,
        { ...source, minimumMinor: state.minimumMinor, deliveryContext },
        cart,
        state.codes,
        state.hasAutomatic,
        state.cashbackState,
      );
    const baseline = previousFavoritePrice(state, (cart) => price(cart, previousDelivery ?? source.deliveryContext));
    const priced = price(state.cart);
    // On an explicit receiving change, establish the external change against the
    // former method at current prices, then accept only the chosen method's difference.
    const before =
      previousDelivery && (containsFavorite(priced) || baseline?.state?.activeProductId)
        ? price(state.cart, previousDelivery)
        : priced;
    // The buyer may also select a cheaper method which eliminates the external rise.
    const comparison = cartPayable(before) < cartPayable(priced) ? before : priced;
    const updated = reconcileFavoritePrice(comparison, baseline);
    if (comparison !== priced) {
      priced.review = comparison.review;
      priced.revision = comparison.revision;
    }
    if (state.changed || state.initial || ((updated || before !== priced) && priced.lines.length))
      persistCart(storage, customer, priced);
    return priced;
  };
  return inTransaction ? read() : storage.transactionSync(read);
}

// Older saved carts contain catalog lines but no payable total. Evaluate their existing
// offers once with the pre-program rules when a choice first reaches that cart.
export function previousFavoritePrice(state: ReturnType<typeof readCartState>, price: (cart: Cart) => Cart) {
  if (!state.legacyPrices) return state.savedFavorite;
  const previous = price({ ...state.cart, favoriteProduct: undefined });
  return { state: undefined, payable: cartPayable(previous) };
}

export function containsFavorite(cart: Cart) {
  const activeProductId = cart.favoriteProduct?.activeProductId;
  return !!activeProductId && cart.lines.some((line) => line.available && line.productId === activeProductId);
}

export function reconcileFavoritePrice(cart: Cart, saved: SavedQuote["favorite"]) {
  const stateChanged = JSON.stringify(saved?.state) !== JSON.stringify(cart.favoriteProduct);
  const payable = cartPayable(cart);
  const goodsChanged = saved?.goodsMinor !== undefined && saved.goodsMinor !== cart.totalMinor;
  const favorite = stateChanged || containsFavorite(cart);
  if (
    !favorite &&
    cart.review &&
    !cart.review.includesDelivery &&
    !cart.review.changes.length &&
    cart.totalMinor <= cart.review.beforeMinor
  ) {
    cart.review = undefined;
    return true;
  }
  if (!favorite && !goodsChanged) return false;
  if (!stateChanged && saved?.payable === payable && !goodsChanged) return false;
  // Standard carts compare goods: choosing delivery explicitly is not external repricing.
  const beforeMinor = favorite ? saved?.payable : saved?.goodsMinor;
  if (beforeMinor !== undefined && (favorite ? payable : cart.totalMinor) > beforeMinor) {
    cart.review = {
      beforeMinor: cart.review?.beforeMinor ?? beforeMinor,
      ...(favorite && { includesDelivery: true as const }),
      changes: cart.review?.changes ?? [],
    };
    cart.revision++;
  }
  return true;
}
