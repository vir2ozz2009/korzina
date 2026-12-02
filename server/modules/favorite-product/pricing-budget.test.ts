import { beforeAll, expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import { assertSqlBudget } from "../../metrics";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, catalogStub, shopRequest } from "../catalog/testing";
import { buy, setupCheckout } from "../checkout/testing";
import { favoritePricingFixture as fixture } from "./pricing-fixture";
import { buyer, confirm, post, sellerPath, shop, terms } from "./testing";

beforeAll(setupPlatform);
it("измеряет cart/quote/checkout для действующей программы и выбора", async () => {
  const { actor } = await fixture();
  const call = (path: string, body: object) =>
    catalogStub().fetch(
      new Request(`https://internal/api/${path}`, {
        method: "POST",
        headers: {
          ...actor,
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
          "x-korzina-shop": encodeURIComponent(
            JSON.stringify({
              id: shop,
              slug: "lavka",
              name: "Test",
              status: "active",
              plan: "base",
              createdAt: 0,
              features: { promotions: true, favoriteProduct: true },
            }),
          ),
        },
        body: JSON.stringify(body),
      }),
    );
  const prices = await shopRequest("favorite-product/prices", actor);
  expect(prices.status).toBe(200);
  const privateMetric = JSON.parse(prices.headers.get("x-korzina-sql") ?? "null");
  console.log("favorite private prices budget", privateMetric);
  assertSqlBudget(privateMetric, { sql: 5, rowsRead: 17, rowsWritten: 0 });
  const cart = await shopRequest("cart", actor);
  const quote = await call("quote", {});
  const placed = await call("checkout", {
    payment: "cash",
    quoteRevision: (await quote.json<{ quoteRevision: string }>()).quoteRevision,
  });
  expect([cart.status, quote.status, placed.status]).toEqual([200, 200, 201]);
  const metrics = [cart, quote, placed].map((r) => JSON.parse(r.headers.get("x-korzina-sql") ?? "null"));
  console.log("favorite pricing budgets", metrics);
  for (const [index, metric] of metrics.entries()) {
    assertSqlBudget(
      metric,
      [
        { sql: 3, rowsRead: 15, rowsWritten: 0 },
        { sql: 6, rowsRead: 18, rowsWritten: 3 },
        { sql: 12, rowsRead: 30, rowsWritten: 17 },
      ][index],
    );
    expect(metric.transactions).toBe(1);
  }
});

it("минимум заказа использует любимую цену, повторное чтение фасовки с акцией сохраняет принятую ревизию", async () => {
  const { actor, read } = await fixture();
  await catalogSql("UPDATE variants SET old_price_minor=10000,price_minor=9000 WHERE id='sku-01'");
  const changed = await read();
  const accepted = await (
    await buy("cart", { confirm: true, expectedRevision: changed.revision }, actor.Cookie)
  ).json<Cart>();
  expect(accepted).toMatchObject({ totalMinor: 16000, lines: [{ priceMinor: 9000, oldPriceMinor: 10000 }] });
  for (let i = 0; i < 2; i++) {
    const latest = await read();
    expect(latest.revision).toBe(accepted.revision);
    expect(latest.review).toBeUndefined();
  }
  expect(await (await buy("quote", {}, actor.Cookie)).json()).toMatchObject({
    lines: [{ priceMinor: 9000, oldPriceMinor: 10000, totalMinor: 16000 }],
  });
  await catalogSql("UPDATE settings SET value=json_set(value,'$.minimumMinor',17000) WHERE key='purchase_payment'");
  const quote = await buy("quote", {}, actor.Cookie);
  expect(quote.status).toBe(409);
  expect(await quote.json()).toMatchObject({ error: { code: "MIN_ORDER_SUM", details: { itemsMinor: 16000 } } });
});

it.each([false, true])(
  "первый выбор после публикации сохраняет прежние групповые 180 (историческая корзина %s)",
  async (legacy) => {
    await catalogSql("DELETE FROM settings WHERE key='favorite_product_program'");
    await catalogSql("DELETE FROM favorite_product_program_events");
    await setupCheckout();
    await catalogSql("UPDATE catalog_state SET currency='RUB'");
    await catalogSql("UPDATE variants SET price_minor=9000,old_price_minor=10000,stock=NULL WHERE id='sku-01'");
    const actor = await buyer(legacy ? 220269 : 220268),
      owner = await sellerFixture(shop);
    const promotion = await postAuth(
      "/api/seller/promotions?store=lavka",
      {
        action: "publish",
        revision: 0,
        terms: {
          name: "Подарок",
          kind: "automatic",
          confirmed: false,
          discount: { type: "fixed", value: 0 },
          scope: { type: "variants", ids: ["sku-01"] },
          group: { type: "gift", buy: 2, gift: 1 },
        },
      },
      owner.headers,
    );
    expect(promotion.status, await promotion.text()).toBe(200);
    const initial = await (
      await buy("cart", { variantId: "sku-01", quantity: 3, expectedRevision: 0 }, actor.Cookie)
    ).json<Cart>();
    expect(initial.totalMinor).toBe(18000);
    if (legacy)
      await catalogSql("UPDATE carts SET quote=json_remove(quote,'$.favorite') WHERE customer=?", "telegram:220269");
    expect((await postAuth(sellerPath, { action: "publish", expectedRevision: 0, terms }, owner.headers)).status).toBe(
      200,
    );
    expect((await post("", await confirm("sku-01", actor), actor)).status).toBe(200);
    const changed = await (await getAuth("/api/cart?shop=lavka", actor)).json<Cart>();
    expect(changed).toMatchObject({
      totalMinor: 18000,
      lines: [{ quantity: 3 }],
      favoriteProduct: { activeProductId: "product-01" },
    });
    expect(changed.review).toBeUndefined();
  },
);
