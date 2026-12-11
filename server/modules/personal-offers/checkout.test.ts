import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { QuoteResponse } from "../../../src/shared/contracts/checkout";
import { resolveFeatures } from "../../../src/shared/flags";
import { newToken, tokenHash } from "../../auth/tokens";
import { assertSqlBudget, type SqlMetrics } from "../../metrics";
import { getAuth, postAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogStub, shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("consumes only the winning one-time offer with the order, replaying without another use", async () => {
  const shop = "korzina-demo-test2";
  const subject = "telegram:9001";
  const token = newToken();
  const headers = { Authorization: `Bearer ${token}` };
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,'telegram',?)",
    [await tokenHash(token), subject, Date.now() + 60000],
    shop,
  );
  await shopCatalogSql(
    "UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=1,visible=1 WHERE id='sku-01'",
    [],
    shop,
  );
  await shopCatalogSql(
    "UPDATE settings SET value=? WHERE key='fulfillment'",
    [JSON.stringify({ pickup: { address: "Учебный адрес", hours: "09:00–20:00" } })],
    shop,
  );
  await shopCatalogSql(
    "UPDATE settings SET value=? WHERE key='receiving_schedule'",
    [JSON.stringify({ timeZone: "Asia/Ho_Chi_Minh", pickup: { mode: "after_order", days: {} } })],
    shop,
  );
  await shopCatalogSql(
    "UPDATE settings SET value=? WHERE key='purchase_payment'",
    [JSON.stringify({ minimumMinor: 0, methods: ["cash", "transfer"], instruction: "Тест" })],
    shop,
  );
  for (const [id, value] of [
    ["offer5", 500],
    ["offer10", 1000],
  ] as const) {
    const terms = {
      name: "Личная скидка",
      kind: "automatic",
      discount: { type: "percent", value },
      scope: { type: "all" },
      confirmed: true,
      personalLimit: 1,
    };
    await shopCatalogSql(
      "INSERT INTO promo_offers(id,revision,state,kind,terms,actor,updated_at) VALUES(?,1,'published','automatic',?,'seller',1)",
      [id, JSON.stringify(terms)],
      shop,
    );
    await shopCatalogSql(
      "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES(?,?,'next',1)",
      [id, subject],
      shop,
    );
  }
  const post = (path: string, body: object, key = crypto.randomUUID()) =>
    postAuth(`/api/${path}?shop=test2`, body, { ...headers, "Idempotency-Key": key });
  const added = await post("cart", { variantId: "sku-01", quantity: 1, expectedRevision: 0 });
  expect(added.status).toBe(200);
  const cart = await added.json<Cart>();
  expect(cart.totalMinor).toBe(90000);
  const receiving = await post("receiving", {
    receiving: { mode: "pickup" },
    expectedRevision: cart.revision,
    complete: true,
  });
  expect(receiving.status).toBe(200);
  const quoted = await post("quote", {});
  expect(quoted.status).toBe(200);
  const quote = await quoted.json<QuoteResponse>();
  const keys = [crypto.randomUUID(), crypto.randomUUID()];
  const place = (key: string) =>
    catalogStub(shop).fetch(
      new Request("https://demo.korzina.app/api/checkout", {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json",
          "Idempotency-Key": key,
          "x-korzina-shop": encodeURIComponent(
            JSON.stringify({
              id: shop,
              slug: "test2",
              name: "Test",
              status: "active",
              plan: "base",
              createdAt: 0,
              features: resolveFeatures([]),
            }),
          ),
        },
        body: JSON.stringify({ quoteRevision: quote.quoteRevision, payment: "cash" }),
      }),
    );
  const results = await Promise.all(keys.map(place));
  expect(results.map((response) => response.status).sort()).toEqual([201, 409]);
  expect(
    await results
      .find((response) => response.status === 400)
      ?.clone()
      .json(),
  ).toMatchObject({ error: { code: "VALIDATION", message: "Корзина пуста" } });
  const winner = results.findIndex((response) => response.status === 201);
  const order = results[winner];
  assertSqlBudget(JSON.parse(order.headers.get("x-korzina-sql") ?? "null") as SqlMetrics, {
    sql: 15,
    rowsRead: 38,
    rowsWritten: 24,
  });
  const snapshotOrder = await order.json<{ number: number; totalMinor: number }>();
  expect(snapshotOrder.totalMinor).toBe(90000);
  expect(await (await place(keys[winner])).json()).toEqual(snapshotOrder);
  expect(
    await shopCatalogSql("SELECT offer_id AS id FROM promo_uses WHERE released_at IS NULL ORDER BY offer_id", [], shop),
  ).toEqual([{ id: "offer10" }]);
  const buyer = await getAuth("/api/profile/offers?shop=test2", headers);
  expect(buyer.status).toBe(200);
  const remaining = await buyer.json<{ items: { id: string }[] }>();
  expect(remaining.items.map((x) => x.id)).toEqual(["offer5"]);
  const cancelKey = crypto.randomUUID();
  const cancel = () => post(`orders/${snapshotOrder.number}/cancel`, { expectedVersion: 0 }, cancelKey);
  const cancelled = await cancel();
  expect(cancelled.status).toBe(200);
  expect(await (await cancel()).json()).toEqual(await cancelled.json());
  const restored = await (await getAuth("/api/profile/offers?shop=test2", headers)).json<{ items: { id: string }[] }>();
  expect(restored.items.map(({ id }) => id).sort()).toEqual(["offer10", "offer5"]);
  const events = await shopCatalogSql(
    "SELECT event FROM personal_offer_history WHERE offer_id='offer10' ORDER BY created_at,event",
    [],
    shop,
  );
  expect(events).toHaveLength(2);
  expect(events).toEqual(expect.arrayContaining([{ event: "used" }, { event: "restored" }]));
});
