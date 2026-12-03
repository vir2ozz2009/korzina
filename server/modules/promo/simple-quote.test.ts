import { expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { OrderResult } from "../../../src/shared/contracts/checkout";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { getAuth, sellerFixture } from "../../testing/auth";
import { catalogSql } from "../catalog/testing";
import { buy, customer, getQuote } from "../checkout/testing";
import { readCart, seller, shop, terms } from "./cart-followup-fixture";

it.each(["automatic", "code"] as const)(
  "PROMO-SIMPLE К2–К5 · %s: пример = quote, добор акционным товаром, нулевой расход",
  async (kind) => {
    const { headers } = await sellerFixture(shop);
    await catalogSql("UPDATE catalog_state SET currency='RUB' WHERE id=1");
    await catalogSql(
      "UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=25,visible=1 WHERE id='sku-01'",
    );
    await catalogSql(
      "UPDATE variants SET price_minor=50000,old_price_minor=80000,stock=25,visible=1 WHERE id='sku-02'",
    );
    const draft: PromoTerms = {
      ...terms,
      kind,
      code: kind === "code" ? "SIMPLE" : undefined,
      minimumMinor: 150000,
      discount: { type: "fixed", value: 20000 },
      publicInCart: true,
    };
    expect((await seller(headers, { action: "publish", revision: 0, terms: draft })).status).toBe(200);
    const Cookie = await customer("sku-01");
    if (kind === "code")
      expect(
        (
          await buy(
            "cart",
            { promoAction: "apply", code: "SIMPLE", expectedRevision: (await readCart(Cookie)).revision },
            Cookie,
          )
        ).status,
      ).toBe(200);
    const below = await readCart(Cookie);
    expect(kind === "code" ? below.promo?.missingMinor : below.promo?.hint?.missingMinor).toBe(50000);
    expect(
      (await buy("cart", { variantId: "sku-02", quantity: 1, expectedRevision: below.revision }, Cookie)).status,
    ).toBe(200);
    const mixed = await readCart(Cookie);
    expect(mixed).toMatchObject({ totalMinor: 130000, adjustments: [{ amount: -20000 }] });
    const example = await seller(
      headers,
      {
        terms: draft,
        enteredCode: draft.code ?? null,
        confirmed: true,
        completed: 0,
        lines: [
          { variantId: "sku-01", quantity: 1 },
          { variantId: "sku-02", quantity: 1 },
        ],
      },
      "/example",
    );
    expect(example.status).toBe(200);
    expect((await example.json<Cart>()).totalMinor).toBe(mixed.totalMinor);
    expect((await getQuote(Cookie)).totalMinor).toBe(mixed.totalMinor);
    expect(
      (await buy("cart", { variantId: "sku-01", quantity: 0, expectedRevision: mixed.revision }, Cookie)).status,
    ).toBe(200);
    expect(await readCart(Cookie)).toMatchObject({ totalMinor: 50000, adjustments: [] });
    const offers = await (await getAuth("/api/cart/promotions?shop=lavka", { Cookie })).json();
    expect(offers).toMatchObject([{ applicable: false, reason: "regular_price" }]);
    const quote = await getQuote(Cookie);
    expect((await buy("checkout", { payment: "cash", quoteRevision: quote.quoteRevision }, Cookie)).status).toBe(201);
    expect(await catalogSql("SELECT COUNT(*) AS n FROM promo_uses")).toEqual([{ n: 0 }]);
  },
);

it("PROMO-SIMPLE К6 · старый снимок заказа неизменен, новая цена открытой корзины требует подтверждения", async () => {
  const { headers } = await sellerFixture(shop);
  const draft = {
    ...terms,
    totalLimit: undefined,
    kind: "automatic" as const,
    code: undefined,
    discount: { type: "percent" as const, value: 1000 },
  };
  expect((await seller(headers, { action: "publish", revision: 0, terms: draft })).status).toBe(200);
  const Cookie = await customer("sku-01");
  const quote = await getQuote(Cookie);
  const placed = await buy("checkout", { payment: "cash", quoteRevision: quote.quoteRevision }, Cookie);
  expect(placed.status).toBe(201);
  const order = await placed.json<OrderResult>();
  const snapshot = await catalogSql("SELECT snapshot FROM orders WHERE number=?", order.number);
  const open = await customer("sku-01");
  const openQuote = await getQuote(open);
  const openCart = await readCart(open);
  expect(openQuote.totalMinor).toBe(44100);
  // A cart/quote persisted by the previous rule: sale 49 000 minus the old automatic 10%.
  await catalogSql("UPDATE variants SET old_price_minor=60000 WHERE id='sku-01'");
  const blockedChange = await buy(
    "cart",
    {
      variantId: "sku-01",
      quantity: 2,
      expectedRevision: openCart.revision,
    },
    open,
  );
  expect(blockedChange.status).toBe(409);
  expect(await blockedChange.json()).toMatchObject({
    error: { code: "QUOTE_CHANGED", details: { cart: { count: 1, review: { beforeMinor: 44100 } } } },
  });
  const changed = await readCart(open);
  expect(changed).toMatchObject({ totalMinor: 49000, adjustments: [], review: { beforeMinor: 44100, changes: [] } });
  const rejected = await buy("checkout", { payment: "cash", quoteRevision: openQuote.quoteRevision }, open);
  expect(rejected.status).toBe(409);
  expect(await rejected.json()).toMatchObject({ error: { code: "QUOTE_CHANGED" } });
  expect((await buy("quote", {}, open)).status).toBe(409);
  expect((await buy("cart", { confirm: true, expectedRevision: changed.revision }, open)).status).toBe(200);
  expect((await getQuote(open)).totalMinor).toBe(49000);
  expect(await catalogSql("SELECT snapshot FROM orders WHERE number=?", order.number)).toEqual(snapshot);
});
