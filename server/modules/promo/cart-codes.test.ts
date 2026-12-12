import { expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { getAuth, sellerFixture } from "../../testing/auth";
import { catalogSql } from "../catalog/testing";
import { buy, customer } from "../checkout/testing";
import { type Candidate, calculatePromo } from "./calculate";
import { cartCodeOffers, cartPromoPresentation } from "./cart-codes";
import { readCart, seller, shop, terms } from "./cart-followup-fixture";

const cart: Cart = {
  revision: 1,
  currency: "VND",
  count: 1,
  itemsMinor: 100000,
  totalMinor: 100000,
  adjustments: [],
  lines: [
    {
      variantId: "one",
      productId: "product",
      name: "Товар",
      unit: "",
      quantity: 1,
      priceMinor: 100000,
      totalMinor: 100000,
      stock: 10,
      available: true,
      image: null,
    },
  ],
};
const buyer = { confirmed: false, completed: 0, exactUsed: false };
function offer(id: string, value: number, extra: Partial<PromoTerms> = {}): Candidate {
  return {
    id,
    revision: 1,
    used: 0,
    personalUsed: 0,
    status: "active",
    terms: {
      ...terms,
      totalLimit: undefined,
      code: id,
      publicInCart: true,
      discount: { type: "fixed", value },
      ...extra,
    },
  };
}
it("A18/24: ranks money, unknown delivery, and missing sums; excludes hidden/unauthorized/groups and deduplicates codes", () => {
  const candidates = [
    offer("TEN", 1000, { discount: { type: "percent", value: 1000 } }),
    offer("FIX", 15000),
    offer("SHIP", 0, { delivery: true }),
    offer("M80", 40000, { minimumMinor: 180000 }),
    offer("M50", 40000, { minimumMinor: 150000 }),
    offer("HIDDEN", 90000, { publicInCart: false }),
    offer("TRUST", 90000, { confirmed: true }),
    offer("AUTO", 90000, { kind: "automatic", code: undefined }),
  ];
  const known = cartCodeOffers(cart, candidates, buyer, { applicable: true, feeMinor: 20000 });
  expect(known.applicableCount).toBe(3);
  expect(known.items.map((item) => item.id)).toEqual(["SHIP", "FIX", "TEN", "M50", "M80"]);
  const unknown = cartCodeOffers(cart, [...candidates, candidates[0]], buyer, { applicable: true, feeMinor: null });
  expect(unknown.applicableCount).toBe(3);
  expect(unknown.items.map((item) => item.id)).toEqual(["FIX", "TEN", "SHIP", "M50", "M80"]);
  expect(unknown.items[2].savingsMinor).toBeNull();
  const unknownDelivery = cartCodeOffers(
    cart,
    [offer("SHIP1", 0, { delivery: true }), offer("SHIP2", 0, { delivery: true })],
    buyer,
    { applicable: true, feeMinor: null },
  );
  expect(unknownDelivery.items.map((item) => item.id)).toEqual(["SHIP1", "SHIP2"]);
  expect(cartCodeOffers(cart, candidates, buyer, { applicable: false, feeMinor: 0 }).applicableCount).toBe(2);
});
it("A23: total count covers all pages, stable order continues without duplicate codes; obsolete revision starts a fresh list", () => {
  const candidates = Array.from({ length: 61 }, (_, i) => offer(`C${i}`, i + 1));
  const first = cartCodeOffers(cart, candidates, buyer);
  expect(first.applicableCount).toBe(61);
  expect(first.items).toHaveLength(50);
  const next = cartCodeOffers(cart, candidates, buyer, undefined, first.nextCursor);
  expect(next.items).toHaveLength(11);
  expect(new Set([...first.items, ...next.items].map((item) => item.id)).size).toBe(61);
  expect(next.nextCursor).toBeUndefined();
  expect(cartCodeOffers({ ...cart, revision: 2 }, candidates, buyer, undefined, first.nextCursor).items).toEqual(
    first.items,
  );
});
it("A20–22: entered code is a goal; competing percentage is not promised; delivery ties use actual money", () => {
  const entered = offer("WAIT", 1000, { discount: { type: "percent", value: 1000 }, minimumMinor: 170000 });
  const priced = calculatePromo(cart, [entered], buyer, () => "", "WAIT");
  expect(priced.promo).toMatchObject({ reason: "minimum", hint: { type: "code", missingMinor: 70000, label: "10%" } });
  priced.delivery = { feeMinor: 20000, baseMinor: 20000, missingMinor: 70000 };
  cartPromoPresentation(priced, cart, [entered], buyer, { feeMinor: 20000, applicable: true });
  expect(priced.promo?.hint?.type).toBe("delivery");
  const better = calculatePromo(
    cart,
    [
      offer("LIVE", 2000, { discount: { type: "percent", value: 2000 } }),
      offer("LOW", 1500, {
        kind: "automatic",
        code: undefined,
        discount: { type: "percent", value: 1500 },
        minimumMinor: 500000,
      }),
    ],
    buyer,
    () => "",
    "LIVE",
  );
  expect(better.promo?.hint).toBeUndefined();
  const ship = offer("WAITSHIP", 0, { delivery: true, minimumMinor: 170000 });
  const delivery = { applicable: true, feeMinor: 20000 };
  const awaiting = calculatePromo(cart, [ship], buyer, () => "", "WAITSHIP", undefined, delivery);
  cartPromoPresentation(awaiting, cart, [ship], buyer, delivery);
  expect(awaiting.promo?.hint).toMatchObject({ type: "delivery", missingMinor: 70000 });
});
it("A12/14/15: same cart response carries authorized codes without applying them; commands and removal preserve actual totals", async () => {
  const { headers } = await sellerFixture(shop);
  for (const spec of [
    { ...terms, code: "SAVE5", totalLimit: undefined, discount: { type: "fixed", value: 5000 }, publicInCart: true },
    { ...terms, code: "PRIVATE", publicInCart: true, confirmed: true },
    { ...terms, code: "HIDDEN", publicInCart: false },
  ])
    expect((await seller(headers, { action: "publish", revision: 0, terms: spec })).status).toBe(200);
  const Cookie = await customer("sku-01");
  const before = await readCart(Cookie);
  expect(before.promo?.codes).toMatchObject({
    applicableCount: 1,
    items: [{ terms: { code: "SAVE5" }, applicableNow: true, savingsMinor: 5000 }],
  });
  expect(before.adjustments).toEqual([]);
  const command = { promoAction: "apply", code: "SAVE5", expectedRevision: before.revision };
  const response = await buy("cart", command, Cookie);
  expect(response.status).toBe(200);
  const after = await response.json<Cart>();
  expect(after.totalMinor).toBe(before.totalMinor - 5000);
  expect(after.promo).toMatchObject({ reason: "applied", codes: { applicableCount: 1 } });
  expect((await buy("cart", { ...command, code: "HIDDEN" }, Cookie)).status).toBe(409);
  expect((await getAuth("/api/cart?shop=test2", { Cookie })).status).toBe(200);
  const removed = await buy("cart", { promoAction: "remove", expectedRevision: after.revision }, Cookie);
  expect(await removed.json()).toMatchObject({ totalMinor: before.totalMinor, adjustments: [] });
  const plan = await catalogSql(
    "EXPLAIN QUERY PLAN SELECT 1 FROM promo_offers p WHERE p.kind='code' AND p.state='published'",
  );
  expect(plan.some((row) => String(row.detail).includes("promo_active_idx"))).toBe(true);
});
