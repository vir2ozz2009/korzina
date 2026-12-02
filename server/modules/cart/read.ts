import type { Cart } from "../../../src/shared/contracts/cart";
import { priceCart } from "../cashback/cart-pricing";
import { readCartState } from "./cart-state";
import { type CartSource, type SavedQuote, savedQuote } from "./quote";

export function persistCart(storage: DurableObjectStorage, customer: string, cart: Cart) {
  const lines = cart.lines.map(({ variantId, quantity }) => ({ variantId, quantity }));
  storage.sql.exec(
    `INSERT INTO carts(customer,revision,lines,quote,updated_at) VALUES(?,?,?,?,?)
     ON CONFLICT(customer) DO UPDATE SET revision=excluded.revision,lines=excluded.lines,quote=excluded.quote,updated_at=excluded.updated_at`,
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
): Cart {
  const read = () => {
    const state = readCartState(storage, customer, source);
    const price = (cart: Cart) =>
      priceCart(
        storage,
        customer,
        { ...source, minimumMinor: state.minimumMinor },
        cart,
        state.codes,
        state.hasAutomatic,
        state.cashbackState,
      );
    const baseline = previousFavoritePrice(state, price);
    const priced = price(state.cart);
    const updated = reconcileFavoritePrice(priced, baseline);
    if (state.changed || state.initial || (updated && priced.lines.length)) persistCart(storage, customer, priced);
    return priced;
  };
  return inTransaction ? read() : storage.transactionSync(read);
}

// Older saved carts contain catalog lines but no payable total. Evaluate their existing
// offers once with the pre-program rules when a choice first reaches that cart.
export function previousFavoritePrice(state: ReturnType<typeof readCartState>, price: (cart: Cart) => Cart) {
  if (!state.legacyPrices) return state.savedFavorite;
  const previous = price({ ...state.cart, favoriteProduct: undefined });
  return { state: undefined, payable: previous.totalMinor + (previous.delivery?.feeMinor ?? 0) };
}

export function reconcileFavoritePrice(cart: Cart, saved: SavedQuote["favorite"]) {
  if (JSON.stringify(saved?.state) === JSON.stringify(cart.favoriteProduct)) return false;
  const payable = cart.totalMinor + (cart.delivery?.feeMinor ?? 0);
  if (saved && payable > saved.payable) {
    cart.review ??= { beforeMinor: saved.payable, changes: [] };
    cart.revision++;
  }
  return true;
}
