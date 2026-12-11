import type { Cart } from "../src/shared/contracts/cart";
import type { FavoriteProductItem, FavoriteProductTerms } from "../src/shared/contracts/favorite-product";
export const now = Date.parse("2026-12-02T15:00:00Z"),
  midnight = Date.parse("2026-12-02T21:00:00Z");
export const zone = "Europe/Moscow",
  currency = "RUB";
export const defaults: FavoriteProductTerms = {
  rateBps: 2000,
  assortment: { mode: "all" },
  startMode: "immediate",
  durationDays: null,
  changeDays: 1,
  threshold: null,
};
const product = (productId: string, name: string, packs: [string, string, number][]): FavoriteProductItem => ({
  productId,
  name,
  image: null,
  variants: packs.map(([id, name, baseMinor]) => ({
    id,
    name,
    available: true,
    stock: 12,
    baseMinor,
    priceMinor: baseMinor,
    favoriteMinor: baseMinor * 0.8,
    expectedMinor: baseMinor * 0.8,
    reason: "favorite",
  })),
});
export const products = [
  product("granola", "Гранола с орехами", [
    ["g300", "300 г", 100000],
    ["g600", "600 г", 200000],
  ]),
  product("kefir", "Кефир фермерский", [["k500", "500 мл", 20000]]),
  product("pear", "Груши сезонные", [["pear1", "1 кг", 35000]]),
  product("apple", "Яблоки", [["a1", "1 кг", 20000]]),
];
const bootstrap = {
  id: "fixture-favorite",
  slug: "test2",
  name: "Учебный магазин",
  status: "active",
  plan: "standard",
  createdAt: now,
  features: { favoriteProduct: true, cashback: true, promotions: true, maps: false },
  timeZone: zone,
  favoriteProductPublished: true,
};
export function htmlFixture(html: string, published: boolean, storefront = { id: bootstrap.id, slug: bootstrap.slug }) {
  const script =
    '<script id="shop-context" type="application/json">' +
    JSON.stringify({ ...bootstrap, ...storefront, favoriteProductPublished: published }) +
    "</script>";
  return html
    .replace(/<script[^>]*id="shop-context"[^>]*>[\s\S]*?<\/script>/u, "")
    .replace("</head>", `${script}</head>`);
}
export const shop = { ...bootstrap, role: "owner", promotions: true, permissions: ["orders", "payments"] };
export const fulfillment = {
  available: true,
  mode: "delivery",
  feeMinor: 10000,
  payee: "shop",
  name: "Доставка",
} as const;
export const receiving = { mode: "delivery", address: "ул. Садовая, 12" } as const;
export const defaultLines = [
  { variantId: "g300", quantity: 1 },
  { variantId: "k500", quantity: 5 },
];
export function sampleCart(active: string | null, lines = defaultLines, rate = 2000): Cart {
  const entries = lines.flatMap((line) => {
    const product = products.find((p) => p.variants.some((v) => v.id === line.variantId))!;
    const pack = product.variants.find((v) => v.id === line.variantId)!;
    return [
      {
        ...line,
        image: null,
        name: product.name,
        productId: product.productId,
        unit: pack.name,
        stock: 12,
        available: true,
        priceMinor: pack.baseMinor,
        totalMinor: line.quantity * pack.baseMinor * (product.productId === active ? 1 - rate / 10000 : 1),
      },
    ];
  });
  const allocations = entries
    .filter((l) => l.productId === active)
    .map((l) => ({
      variantId: l.variantId,
      amount: l.priceMinor * l.quantity - l.totalMinor,
      baseMinor: l.priceMinor,
      units: [{ quantity: l.quantity, paidMinor: l.totalMinor / l.quantity }],
    }));
  const itemsMinor = entries.reduce((s, l) => s + l.quantity * l.priceMinor, 0),
    totalMinor = entries.reduce((s, l) => s + l.totalMinor, 0);
  const eligibleMinor = entries.reduce((s, l) => s + (l.productId === active ? 0 : l.totalMinor), 0);
  return {
    revision: active ? 2 : 1,
    currency,
    count: entries.reduce((n, l) => n + l.quantity, 0),
    itemsMinor,
    totalMinor,
    lines: entries,
    favoriteProduct: {
      choiceRevision: active ? 1 : 0,
      programRevision: 1,
      activeProductId: active,
      currentProductId: active,
      futureProductId: null,
      nextChangeAt: null,
      rateBps: rate,
    },
    adjustments:
      active && allocations.length
        ? [
            {
              kind: "favorite_product",
              sourceId: active,
              productId: active,
              label: `Любимый товар −${rate / 100}%`,
              rateBps: rate,
              amount: totalMinor - itemsMinor,
              allocations,
            },
          ]
        : [],
    cashback: {
      status: "active",
      programRevision: 1,
      accountRevision: 1,
      rateBps: 500,
      limitBps: 2000,
      availableMinor: 35000,
      reservedMinor: 0,
      eligibleMinor,
      maximumMinor: Math.min(35000, eligibleMinor * 0.2),
      earnMinor: totalMinor * 0.05,
      spendMinor: 0,
      requestedMinor: null,
      withoutDiscounts: false,
      needsConfirmation: false,
      units: [],
    },
  };
}
export function orderFixture() {
  const cart = sampleCart("granola", [
    { variantId: "g300", quantity: 2 },
    { variantId: "k500", quantity: 5 },
  ]);
  return {
    ...cart,
    lines: cart.lines.map((line) => (line.productId === "kefir" ? { ...line, name: "Кефир" } : line)),
    cashback: undefined,
    number: 104,
    revision: 1,
    version: 1,
    createdAt: now,
    stage: "completed",
    paymentStatus: "confirmed",
    payment: "cash",
    deliveryMinor: 10000,
    totalMinor: cart.totalMinor + 10000,
    itemsBeforeDiscountMinor: cart.itemsMinor,
    itemsMinor: cart.totalMinor,
    receiving,
    fulfillment,
    time: null,
    phone: null,
    telegramLinked: true,
    canCancel: false,
    canReplaceProof: false,
    customerName: "Мария",
    customerId: "",
    timeZone: zone,
    packed: [],
    handedOff: true,
    readyForPickup: true,
    deliveryAssigned: true,
    permissions: { assembly: true, payments: true },
    events: [],
    receipts: [],
    balance: { paidMinor: 270000, refundMinor: 0, debtMinor: 0, outstandingMinor: 0 },
  };
}
export function catalogData() {
  const items = products.map((p) => ({
    id: p.productId,
    name: p.name,
    categoryId: "food",
    brandId: null,
    image: null,
    variants: p.variants.map((v) => ({ id: v.id, name: v.name, photoId: null })),
  }));
  const offers = {
    catalogVersion: 1,
    currency,
    hideOutOfStock: false,
    items: products.flatMap((p) =>
      p.variants.map((v) => ({ ...v, visible: true, productId: p.productId, oldPriceMinor: null })),
    ),
  };
  return { items, offers, catalogVersion: 1, count: items.length, categories: [], brands: [], next: null };
}
