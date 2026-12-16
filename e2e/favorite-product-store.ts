import {
  catalogData,
  currency,
  fulfillment,
  now,
  orderFixture,
  products,
  receiving,
  type sampleCart,
  shop,
  zone,
} from "./favorite-product-data.ts";
export function fixtureStore(path: string, cart: ReturnType<typeof sampleCart>, linked: boolean, logout: () => void) {
  if (path === "/api/cart") return cart;
  if (path === "/api/auth/contact") return { telegramLinked: linked, phone: null, region: "RU" };
  if (path === "/api/auth/session") return { subject: linked ? "telegram:fixture" : null };
  if (path === "/api/auth/guest") return { kind: linked ? "telegram" : "guest" };
  if (path === "/api/auth/logout") {
    logout();
    return {};
  }
  if (path === "/api/profile")
    return {
      name: "Мария",
      telegramLinked: linked,
      phone: null,
      sellerCabinet: false,
      platformAdmin: false,
      summary: { unread: 0, waiting: false, offers: 0 },
    };
  if (path === "/api/profile/offers" || path === "/api/profile/public-offers") return { items: [], nextCursor: null };
  if (path === "/api/seller/cabinet") return { telegramId: "fixture", current: shop, shops: [shop] };
  if (path === "/api/seller/promotions") return { offers: [], prices: [], currency, nextOffset: null };
  const cashback = { revision: 1, status: "active", draft: null, published: { rateBps: 500, limitBps: 2000 } };
  if (path === "/api/seller/cashback") return cashback;
  if (path === "/api/cashback")
    return {
      program: cashback,
      account: { currency, availableMinor: 35000, reservedMinor: 0, correctionMinor: 0, revision: 1 },
      history: [],
      cursor: null,
    };
  if (path === "/api/receiving")
    return {
      revision: 1,
      acceptingOrders: true,
      delivery: { mode: "text", payee: "shop" },
      requiredDetails: [],
      unavailable: {},
      receiving,
      availability: fulfillment,
      savedAddresses: [],
    };
  if (path === "/api/receiving/availability")
    return { mode: "after_order", required: false, time: null, days: [], timeZone: zone };
  if (path === "/api/checkout/summary")
    return {
      currency,
      acceptingOrders: true,
      shortMinor: 0,
      deliveryMinor: 10000,
      totalMinor: cart.totalMinor + 10000,
      availability: fulfillment,
    };
  if (path === "/api/quote")
    return {
      ...cart,
      cashback: undefined,
      paymentSettings: { methods: ["cash"] },
      quoteRevision: "fixture",
      expiresAt: now + 3600000,
      receiving,
      fulfillment,
      time: null,
      phone: null,
      telegramLinked: true,
      itemsBeforeDiscountMinor: cart.itemsMinor,
      itemsMinor: cart.totalMinor,
      deliveryMinor: 10000,
      totalMinor: cart.totalMinor + 10000,
    };
  if (path === "/api/orders/104" || path === "/api/seller/orders/104") return orderFixture();
  if (path === "/api/orders/active") return { rev: "1", data: { orders: [], count: 0 } };
  if (path === "/api/favorites") return { ids: ["granola"], revision: 1 };
  if (path === "/api/cart/promotions" || path === "/api/cart/personal-offers") return [];
  const catalog = catalogData();
  if (path === "/api/favorites/tiles")
    return {
      currency,
      items: catalog.items.slice(0, 1),
      offers: catalog.offers.items.filter((v) => v.productId === "granola"),
    };
  if (path === "/api/catalog/products/granola")
    return {
      ...catalog.items[0],
      description: "Натуральный продукт для завтрака.",
      brandName: null,
      catalogVersion: 1,
      currency,
      variants: products[0].variants.map((v) => ({ ...v, photoId: null, oldPriceMinor: null })),
      images: [],
      recommendations: { items: [], offers: [] },
    };
  if (path === "/api/catalog/document") return catalog;
  if (path === "/api/catalog/offers") return catalog.offers;
  if (path.startsWith("/api/catalog/")) return { ...catalog, preferred: {}, suggestion: null };
  if (path === "/api/seller/orders/badge") return { rev: 1, count: 0 };
  return undefined;
}
