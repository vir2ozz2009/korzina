import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);

it("issues one offer to a confirmed customer and replays the same command without duplicating", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,?,?,?)",
    [
      8601,
      "telegram:8601",
      1000,
      "placed",
      "unpaid",
      JSON.stringify({ ...snapshot, customerName: "Тест", customerNameKey: "тест" }),
    ],
    shop,
  );
  const list = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("тест")}`, owner.headers)
  ).json<{ items: { id: string }[] }>();
  const input = {
    recipientId: list.items[0].id,
    goal: "next",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: null,
  };
  const key = crypto.randomUUID();
  const issue = () =>
    postAuth("/api/seller/personal-offers?store=test2", input, { ...owner.headers, "Idempotency-Key": key });
  const first = await issue();
  expect(first.status).toBe(200);
  const result = await first.json<{ id: string }>();
  const second = await issue();
  expect(await second.json()).toEqual(result);
  const changed = await postAuth(
    "/api/seller/personal-offers?store=test2",
    { ...input, discount: { type: "percent", value: 500 } },
    { ...owner.headers, "Idempotency-Key": key },
  );
  expect(changed.status).toBe(409);
  expect(
    await shopCatalogSql("SELECT COUNT(*) AS n FROM personal_offer_links WHERE offer_id=?", [result.id], shop),
  ).toEqual([{ n: 1 }]);
});

it("rejects guests and unprivileged staff", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  const worker = await sellerFixture(shop, "employee", ["orders"]);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='custom' WHERE shop_id=? AND account_id=?")
    .bind(shop, worker.accountId)
    .run();
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,?,?,?)",
    [
      8602,
      "guest:offer",
      1000,
      "placed",
      "unpaid",
      JSON.stringify({ ...snapshot, customerName: "Гость", customerNameKey: "гость" }),
    ],
    shop,
  );
  const page = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("гость")}`, owner.headers)
  ).json<{ items: { id: string }[] }>();
  const input = {
    recipientId: page.items[0].id,
    goal: "next",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: null,
  };
  expect((await postAuth("/api/seller/personal-offers?store=test2", input, owner.headers)).status).toBe(400);
  expect((await postAuth("/api/seller/personal-offers?store=test2", input, worker.headers)).status).toBe(403);
});

it("revokes an issued offer once and preserves its history", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,?,?,?)",
    [
      8603,
      "telegram:8603",
      1000,
      "placed",
      "unpaid",
      JSON.stringify({ ...snapshot, customerName: "Анна", customerNameKey: "анна" }),
    ],
    shop,
  );
  const list = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("анна")}`, owner.headers)
  ).json<{ items: { id: string }[] }>();
  const input = {
    recipientId: list.items[0].id,
    goal: "next",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: null,
  };
  const created = await (await postAuth("/api/seller/personal-offers?store=test2", input, owner.headers)).json<{
    id: string;
    revision: number;
  }>();
  const key = crypto.randomUUID();
  const revoke = () =>
    postAuth(
      `/api/seller/personal-offers/${created.id}/revoke?store=test2`,
      { expectedRevision: created.revision },
      { ...owner.headers, "Idempotency-Key": key },
    );
  const response = await revoke();
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ id: created.id, status: "disabled", revision: 2 });
  expect((await revoke()).status).toBe(200);
  const events = await shopCatalogSql(
    "SELECT event FROM personal_offer_events WHERE offer_id=? ORDER BY rowid",
    [created.id],
    shop,
  );
  expect(events).toEqual([{ event: "issued" }, { event: "revoked" }]);
});

it("does not allow generic promotion commands to rewrite personal offers", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  const terms = {
    name: "Личная скидка",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    confirmed: true,
  };
  await shopCatalogSql(
    "INSERT INTO promo_offers(id,revision,state,kind,code,terms,actor,updated_at) VALUES('protected',1,'published','automatic',NULL,?,'test',1)",
    [JSON.stringify(terms)],
    shop,
  );
  await shopCatalogSql(
    "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES('protected','telegram:protect','next',1)",
    [],
    shop,
  );
  const response = await postAuth(
    "/api/seller/promotions/protected?store=test2",
    { action: "disable", revision: 1 },
    owner.headers,
  );
  expect(response.status).toBe(404);
});

it("lists the same offer from the recipient card and seller registry", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,?,?,?)",
    [
      8604,
      "telegram:8604",
      1000,
      "placed",
      "unpaid",
      JSON.stringify({ ...snapshot, customerName: "Лена", customerNameKey: "лена" }),
    ],
    shop,
  );
  const page = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("лена")}`, owner.headers)
  ).json<{ items: { id: string }[] }>();
  const input = {
    recipientId: page.items[0].id,
    goal: "next",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: null,
  };
  const created = await (await postAuth("/api/seller/personal-offers?store=test2", input, owner.headers)).json<{
    id: string;
  }>();
  const registry = await getAuth("/api/seller/personal-offers?store=test2", owner.headers);
  expect(registry.status).toBe(200);
  expect(await registry.json()).toMatchObject({
    items: expect.arrayContaining([expect.objectContaining({ id: created.id, recipientId: input.recipientId })]),
  });
  const person = await (
    await getAuth(`/api/seller/personal-offers?store=test2&recipientId=${input.recipientId}`, owner.headers)
  ).json<{ items: { id: string }[] }>();
  expect(person.items.map((item) => item.id)).toContain(created.id);
});
