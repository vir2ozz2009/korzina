import { env } from "cloudflare:workers";
import { beforeAll, expect, it, vi } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { OrderResult } from "../../../src/shared/contracts/checkout";
import { featureStatement } from "../../platform/features";
import { getAuth, postAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { buy, getQuote } from "../checkout/testing";
import { favoritePricingFixture as fixture } from "./pricing-fixture";
import { get, terms } from "./testing";

beforeAll(setupPlatform);
it("ЛТ-13/14 сохраняет версии и доли заказа, рост и off/on требуют нового расчёта до резерва", async () => {
  const { actor, publish, read } = await fixture();
  const quote = await getQuote(actor.Cookie);
  const place = (quoteRevision: string, key?: string) =>
    buy("checkout", { quoteRevision, payment: "cash" }, actor.Cookie, key);
  const key = crypto.randomUUID();
  const order = await (await place(quote.quoteRevision, key)).json<OrderResult>();
  expect(order).toMatchObject({
    totalMinor: 16000,
    favoriteProduct: { choiceRevision: 1 },
    adjustments: [{ allocations: [{ units: [{ quantity: 2, paidMinor: 8000 }] }] }],
  });
  expect(await (await place(quote.quoteRevision, key)).json()).toEqual(order);
  expect((await buy("cart", { variantId: "sku-01", quantity: 1, expectedRevision: 3 }, actor.Cookie)).status).toBe(200);
  expect(
    (await buy("receiving", { receiving: { mode: "pickup" }, expectedRevision: 4, complete: true }, actor.Cookie))
      .status,
  ).toBe(200);
  const old = await getQuote(actor.Cookie);
  expect(old.totalMinor).toBe(8000);
  expect((await publish(1, 1000)).status).toBe(200);
  const changed = await place(old.quoteRevision);
  expect(changed.status).toBe(409);
  expect(await changed.json()).toMatchObject({ error: { code: "QUOTE_CHANGED" } });
  const reviewed = await read();
  expect(reviewed).toMatchObject({ totalMinor: 9000, review: { beforeMinor: 8000 } });
  expect((await buy("cart", { confirm: true, expectedRevision: reviewed.revision }, actor.Cookie)).status).toBe(200);
  const fresh = await getQuote(actor.Cookie);
  for (const enabled of [false, true]) {
    const statement = featureStatement("lavka", "favoriteProduct", enabled);
    await env.PLATFORM.prepare(statement.sql)
      .bind(...statement.params)
      .run();
  }
  expect((await place(fresh.quoteRevision)).status).toBe(409);
  expect(await read()).toMatchObject({ totalMinor: 10000, review: { beforeMinor: 9000 } });
  expect(await (await getAuth(`/api/checkout/orders/${order.number}?shop=lavka`, actor)).json()).toMatchObject({
    totalMinor: 16000,
  });
  expect(await catalogSql("SELECT order_number FROM promo_uses WHERE order_number=?", order.number)).toEqual([]);
});
it("ЛТ-18/20 персональные цены одной проекцией, пример работает с полями черновика без записи", async () => {
  const { actor, owner, read } = await fixture();
  const prices = await get("/prices", actor);
  expect(prices.status).toBe(200);
  expect(prices.headers.get("Cache-Control")).toContain("no-store");
  expect(await prices.json()).toMatchObject({
    favoriteProduct: { currentProductId: "product-01" },
    product: {
      productId: "product-01",
      variants: expect.arrayContaining([
        expect.objectContaining({ id: "sku-01", expectedMinor: 8000, reason: "favorite" }),
      ]),
    },
  });
  const catalog = "/api/catalog/products/product-01?shop=lavka";
  const anonymous = await getAuth(catalog);
  const personalized = await getAuth(catalog, actor);
  expect(anonymous.status).toBe(200);
  expect(await personalized.json()).toEqual(await anonymous.json());
  expect((await get("/prices")).status).toBe(401);
  const sample = await postAuth(
    "/api/seller/favorite-product/example?store=lavka",
    {
      terms: { ...terms, rateBps: 3000 },
      productId: "product-01",
      lines: [{ variantId: "sku-01", quantity: 2 }],
      participates: true,
      selected: true,
    },
    owner.headers,
  );
  expect(sample.status).toBe(200);
  expect(await sample.json()).toMatchObject({ cart: { totalMinor: 14000 }, assignment: { productId: "product-01" } });
  expect(await read()).toMatchObject({ totalMinor: 16000, favoriteProduct: { programRevision: 1, choiceRevision: 1 } });
});

it("после полуночи истёкший выбор инвалидирует quote даже если сумма акционной фасовки не изменилась", async () => {
  vi.useFakeTimers({ now: new Date("2026-12-02T16:59:00Z"), toFake: ["Date"] });
  try {
    const { actor } = await fixture({ durationDays: 1 });
    await catalogSql("UPDATE variants SET old_price_minor=10000, price_minor=7500 WHERE id='sku-01'");
    const revised = await (await getAuth("/api/cart?shop=lavka", actor)).json<Cart>();
    expect((await buy("cart", { confirm: true, expectedRevision: revised.revision }, actor.Cookie)).status).toBe(200);
    const quote = await getQuote(actor.Cookie);
    expect(quote.totalMinor).toBe(15000);
    vi.setSystemTime(new Date("2026-12-02T17:00:00Z"));
    const attempt = await buy("checkout", { payment: "cash", quoteRevision: quote.quoteRevision }, actor.Cookie);
    expect(await attempt.json()).toMatchObject({
      error: { code: "QUOTE_CHANGED", details: { beforeMinor: 15000, afterMinor: 15000 } },
    });
  } finally {
    vi.useRealTimers();
  }
});
it("при гонке публикации и checkout создаёт один прежний снимок либо отклоняет старый quote без резерва", async () => {
  const { actor, publish, subject } = await fixture();
  const quote = await getQuote(actor.Cookie);
  const [published, placed] = await Promise.all([
    publish(1, 1000),
    buy("checkout", { payment: "cash", quoteRevision: quote.quoteRevision }, actor.Cookie),
  ]);
  expect(published.status).toBe(200);
  if (placed.status === 201)
    expect(await placed.json()).toMatchObject({ totalMinor: 16000, adjustments: [{ sourceRevision: 1 }] });
  else expect(await placed.json()).toMatchObject({ error: { code: "QUOTE_CHANGED" } });
  const orders = await catalogSql("SELECT snapshot FROM orders WHERE customer=?", subject);
  expect(orders).toHaveLength(placed.status === 201 ? 1 : 0);
});
it("не подтверждает повышение после публикации обычной сменой количества до получения push", async () => {
  const { actor, publish, read } = await fixture();
  expect((await publish(1, 1000)).status).toBe(200);
  const edit = await buy("cart", { variantId: "sku-01", quantity: 3, expectedRevision: 2 }, actor.Cookie);
  expect(edit.status).toBe(409);
  expect(await edit.json()).toMatchObject({
    error: { code: "QUOTE_CHANGED", details: { cart: { review: { beforeMinor: 16000 } } } },
  });
  expect(await read()).toMatchObject({ lines: [{ quantity: 2 }], totalMinor: 18000 });
});

it("ЛТ-12 списывает только с обычных товаров, просмотр/закрытие сравнения сохраняет выбор и подтверждение снимает скидку", async () => {
  const { actor, read, subject } = await fixture();
  await catalogSql(
    "INSERT OR REPLACE INTO settings(key,value) VALUES('cashback_program',?)",
    JSON.stringify({
      revision: 1,
      publishedRevision: 1,
      status: "active",
      published: { rateBps: 500, limitBps: 2000 },
    }),
  );
  await catalogSql("INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',100000)", subject);
  const [{ id }] = await catalogSql(
    "SELECT id FROM variants WHERE product_id!='product-01' AND visible AND product_available AND NOT product_paused AND sale_pause IS NULL LIMIT 1",
  );
  await catalogSql(
    "UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=NULL WHERE id IN ('sku-01',?)",
    id,
  );
  await catalogSql("UPDATE variants SET price_minor=90000,old_price_minor=100000 WHERE id='sku-01'");
  const reprice = await read();
  let cart = await (
    await buy("cart", { confirm: true, expectedRevision: reprice.revision }, actor.Cookie)
  ).json<Cart>();
  cart = await (
    await buy("cart", { variantId: "sku-01", quantity: 1, expectedRevision: cart.revision }, actor.Cookie)
  ).json<Cart>();
  cart = await (
    await buy("cart", { variantId: String(id), quantity: 1, expectedRevision: cart.revision }, actor.Cookie)
  ).json<Cart>();
  expect(cart).toMatchObject({ totalMinor: 180000, cashback: { maximumMinor: 20000 } });
  const spend = (withoutDiscounts: boolean, amountMinor: number, confirmCashback = false) =>
    buy(
      "cart",
      { cashback: { mode: "spend", amountMinor, withoutDiscounts }, expectedRevision: cart.revision, confirmCashback },
      actor.Cookie,
    );
  cart = await (await spend(false, 20000)).json<Cart>();
  expect(cart).toMatchObject({ totalMinor: 160000, cashback: { earnMinor: 0, spendMinor: 20000 } });
  const comparison = await (
    await buy("cart", { cashbackCompare: true, expectedRevision: cart.revision }, actor.Cookie)
  ).json<Cart>();
  expect(comparison.cashbackAlternative).toMatchObject({
    removedDiscounts: ["Любимый товар −20%"],
    cart: { adjustments: [{ kind: "cashback" }], cashback: { spendMinor: 40000 } },
  });
  expect(await read()).toMatchObject({ totalMinor: 160000, cashback: { withoutDiscounts: false } });
  expect((await spend(true, 40000)).status).toBe(400);
  cart = await (await spend(true, 40000, true)).json<Cart>();
  expect(cart).toMatchObject({
    cashback: { withoutDiscounts: true },
    adjustments: [{ kind: "cashback" }],
    favoriteProduct: { choiceRevision: 1 },
  });
  const restored = await (
    await buy(
      "cart",
      { cashback: { mode: "earn", withoutDiscounts: false, amountMinor: null }, expectedRevision: cart.revision },
      actor.Cookie,
    )
  ).json<Cart>();
  expect(restored).toMatchObject({
    totalMinor: 180000,
    adjustments: [{ kind: "favorite_product" }],
    favoriteProduct: { choiceRevision: 1 },
  });
});

it("FIX1 при выключении сохраняет известную доставку, предупреждает о росте с 110 до 130", async () => {
  const { actor, read } = await fixture();
  await catalogSql("DELETE FROM settings WHERE key='cashback_program'");
  await catalogSql(
    "UPDATE settings SET value=json_set(value,'$.delivery.zones[0].tariff.feeMinor',3000) WHERE key='fulfillment'",
  );
  const receiving = {
    mode: "delivery",
    point: { lat: 10.7769, lon: 106.7009 },
    address: "Учебный дом",
    apartment: "1",
  };
  expect((await buy("receiving", { receiving, expectedRevision: 2, complete: true }, actor.Cookie)).status).toBe(200);
  const one = await (
    await buy("cart", { variantId: "sku-01", quantity: 1, expectedRevision: 3 }, actor.Cookie)
  ).json<Cart>();
  expect(one).toMatchObject({ totalMinor: 8000, delivery: { feeMinor: 3000 } });
  const old = await getQuote(actor.Cookie);
  const statement = featureStatement("lavka", "favoriteProduct", false);
  await env.PLATFORM.prepare(statement.sql)
    .bind(...statement.params)
    .run();
  const current = await read();
  expect(current).toMatchObject({
    totalMinor: 10000,
    delivery: { feeMinor: 3000 },
    review: { beforeMinor: 11000, includesDelivery: true },
    lines: [{ quantity: 1 }],
  });
  expect((await buy("checkout", { payment: "cash", quoteRevision: old.quoteRevision }, actor.Cookie)).status).toBe(409);
  expect((await buy("quote", {}, actor.Cookie)).status).toBe(409);
  expect((await buy("cart", { confirm: true, expectedRevision: current.revision }, actor.Cookie)).status).toBe(200);
  expect(await getQuote(actor.Cookie)).toMatchObject({ totalMinor: 13000 });
});
