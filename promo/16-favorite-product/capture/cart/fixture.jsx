import React from "react";
import { createRoot } from "react-dom/client";
import { CartView } from "./src/features/cart/ui/CartView";
import { CartContinue } from "./src/features/checkout/ui/CartContinue";
import { CartShippingView } from "./src/features/receiving/ui/CartShipping";
import { CartFavorite } from "./src/features/favorite-product/ui/BuyerEntry";
import { resolveTheme } from "./src/shared/theme-presets";
import { priceFavoriteRemainder } from "./src/shared/promo/favorite-pricing";
import { cartTotals } from "./src/shared/cart-totals";

const noop = () => {};
const productId = "granola",
  variantId = "granola-300";
const lines = [
  {
    productId,
    variantId,
    lineId: variantId,
    name: "Гранола",
    unit: "300 г",
    image: "../granola.jpg",
    quantity: 1,
    priceMinor: 45000,
    stock: 20,
    available: true,
  },
];
const initial = {
  currency: "RUB",
  ...cartTotals(lines),
  revision: 1,
  delivery: { feeMinor: 0 },
  favoriteProduct: {
    currentProductId: productId,
    activeProductId: productId,
    rateBps: 2000,
    programRevision: 1,
    choiceRevision: 1,
  },
};
const cart = priceFavoriteRemainder(
  initial,
  initial.lines,
  [],
  [],
  {},
  noop,
  undefined,
  (c) => ({ ...c, adjustments: [], promo: { codes: { applicableCount: 0 } } }),
  noop,
  (c) => ({ total: c.totalMinor, valid: true, usesCode: false }),
  0,
);
if (cart.totalMinor !== 36000 || cart.itemsMinor !== 45000 || cart.adjustments[0].amount !== -9000)
  throw Error("Check failed");
const receive = {
  receiving: { mode: "delivery", address: "ул. Садовая, 12" },
  delivery: {},
  pickup: {},
  acceptingOrders: true,
};
createRoot(document.querySelector("#root")).render(
  <div style={resolveTheme({ preset: "raspberry" })}>
    <CartView
      before={<CartShippingView data={receive} deliveryCondition="Бесплатно" />}
      favorite={<CartFavorite assigned={!!cart.favoriteProduct.currentProductId} />}
      cart={cart}
      query={{}}
      change={noop}
      checking={false}
      onMessages={noop}
      back={noop}
      openLine={noop}
      method="delivery"
      promotion={{ isPending: false }}
      personalOffersEnabled={true}
      shipping={{ mode: "delivery", available: true, tariff: "free", feeMinor: 0 }}
      total={{ totalMinor: cart.totalMinor, deliveryMinor: 0 }}
      footer={<CartContinue summary={{ data: { ...cart, acceptingOrders: true } }} disabled={false} />}
    />
  </div>,
);
