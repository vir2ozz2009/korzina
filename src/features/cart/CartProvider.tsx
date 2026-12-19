import { createContext, type ReactNode, useContext, useRef } from "react";
import { useToast } from "../../app/shell/ToastProvider";
import type { CartLine } from "../../shared/contracts/cart";
import { useShopPrices } from "../favorite-product";
import { useCartData } from "./api";

type CartState = ReturnType<typeof useCartData> & {
  favoritePrices?: ReturnType<typeof useShopPrices>;
  changeTopup: (line: CartLine, quantity: number, currency: string, goal: string, expectedRevision: number) => void;
  change: (line: CartLine, quantity: number, currency: string, undoRemoval?: boolean) => void;
};
const CartContext = createContext<CartState | null>(null);
export function CartProvider({ children, enabled = true }: { children: ReactNode; enabled?: boolean }) {
  const toast = useToast();
  const favoritePrices = useShopPrices(enabled);
  const { query, confirmedCart, mutation, pendingProducts } = useCartData(toast, enabled);
  const sending = useRef(new Set<string>()).current;
  function send(
    line: CartLine,
    quantity: number,
    currency: string,
    options: { undoRemoval?: boolean; topup?: string; expectedRevision?: number },
  ) {
    if (sending.has(line.productId) || pendingProducts.has(line.productId) || !query.data) return;
    sending.add(line.productId);
    void mutation
      .mutateAsync({ line, quantity, currency, ...options, key: crypto.randomUUID() })
      .catch(() => {}) // The mutation reports the error and restores the confirmed cart.
      .finally(() => sending.delete(line.productId));
  }
  const change: CartState["change"] = (line, quantity, currency, undoRemoval) =>
    send(line, quantity, currency, { undoRemoval });
  const changeTopup: CartState["changeTopup"] = (line, quantity, currency, topup, expectedRevision) =>
    send(line, quantity, currency, { topup, expectedRevision });
  return (
    <CartContext value={{ favoritePrices, query, confirmedCart, mutation, pendingProducts, change, changeTopup }}>
      {children}
    </CartContext>
  );
}
export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error("CartProvider is required");
  return cart;
}
