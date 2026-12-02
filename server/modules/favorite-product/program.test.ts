import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, shopCatalogSql } from "../catalog/testing";
import { buyer, get, sellerPath, shop, terms } from "./testing";

beforeAll(setupPlatform);

it("ЛТ-01/13/15/16: owner/manager publish separately from partial drafts, version and role guard replay", async () => {
  const owner = await sellerFixture(shop);
  const manager = await sellerFixture(shop, "employee", ["payments"]);
  const foreign = await sellerFixture("korzina-demo-test2");
  const customer = await buyer(33121);
  expect((await getAuth(sellerPath, foreign.headers)).status).toBe(403);
  expect((await getAuth(sellerPath)).status).toBe(401);
  expect((await getAuth(sellerPath, manager.headers)).status).toBe(403);
  expect(await (await getAuth(sellerPath, owner.headers)).json()).toMatchObject({
    status: "draft",
    draft: null,
    published: null,
    defaults: terms,
    revision: 0,
  });
  expect(await (await get("", customer)).json()).toMatchObject({ program: null });
  const save = (expectedRevision: number, fields: object) =>
    postAuth(sellerPath, { action: "save", expectedRevision, terms: fields }, owner.headers);
  for (const fields of [
    { rateBps: 0 },
    { rateBps: 10_001 },
    { rateBps: 20.5 },
    { changeDays: 1.2 },
    { durationDays: 3_652_059 },
  ])
    expect((await save(0, fields)).status).toBe(400);
  expect(await (await save(0, { rateBps: 2000, threshold: { windowDays: 7 } })).json()).toMatchObject({
    draft: { rateBps: 2000, threshold: { windowDays: 7 } },
    published: null,
    revision: 1,
  });
  expect(
    (await postAuth(sellerPath, { action: "publish", expectedRevision: 1, terms: { rateBps: 2000 } }, owner.headers))
      .status,
  ).toBe(400);
  const missing = { ...terms, assortment: { mode: "selected", productIds: ["other-shop-product"] } };
  expect(
    (await postAuth(sellerPath, { action: "publish", expectedRevision: 1, terms: missing }, owner.headers)).status,
  ).toBe(400);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE shop_id=? AND account_id=?")
    .bind(shop, manager.accountId)
    .run();
  const input = { action: "publish", expectedRevision: 1, terms };
  const key = crypto.randomUUID();
  const headers = { ...manager.headers, "Idempotency-Key": key };
  const result = await postAuth(sellerPath, input, headers);
  expect(result.status).toBe(200);
  const published = await result.json();
  expect(published).toMatchObject({
    status: "active",
    revision: 2,
    publishedRevision: 2,
    draft: null,
    published: terms,
  });
  expect(await (await postAuth(sellerPath, input, headers)).json()).toEqual(published);
  expect(
    await (await postAuth("/api/seller/favorite-product/result?store=lavka", { key }, manager.headers)).json(),
  ).toEqual({
    result: published,
  });
  expect((await postAuth(sellerPath, { ...input, expectedRevision: 2 }, headers)).status).toBe(409);
  expect(await (await save(2, { rateBps: 1000 })).json()).toMatchObject({
    status: "active",
    published: terms,
    publishedRevision: 2,
    revision: 3,
  });
  expect(await (await get("", customer)).json()).toMatchObject({ program: { rateBps: 2000 }, programRevision: 2 });
  expect((await postAuth(sellerPath, { action: "disable", expectedRevision: 2 }, owner.headers)).status).toBe(409);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='cashier' WHERE shop_id=? AND account_id=?")
    .bind(shop, manager.accountId)
    .run();
  expect((await postAuth(sellerPath, input, headers)).status).toBe(403);
  expect((await postAuth("/api/seller/favorite-product/result?store=lavka", { key }, manager.headers)).status).toBe(
    403,
  );
  expect((await postAuth(sellerPath, { action: "disable", expectedRevision: 3 }, owner.headers)).status).toBe(200);
  expect(await (await get("", customer)).json()).toMatchObject({ program: null });
  expect((await postAuth(sellerPath, { action: "enable", expectedRevision: 4 }, owner.headers)).status).toBe(200);
  expect(await (await get("", customer)).json()).toMatchObject({ program: { rateBps: 2000 }, programRevision: 5 });
  expect(await (await get("/terms")).json()).toMatchObject({ program: { rateBps: 2000 } });
  const list = "/api/favorite-product/products?shop=lavka";
  const page = await (await getAuth(`${list}&limit=1`, customer)).json<{
    items: { productId: string }[];
    next: string;
  }>();
  expect(page.items).toHaveLength(1);
  expect(page.next).toBeTruthy();
  const second = await (await getAuth(`${list}&limit=1&cursor=${encodeURIComponent(page.next)}`, customer)).json<
    typeof page
  >();
  expect(second.items).toHaveLength(1);
  expect(second.items[0].productId).not.toBe(page.items[0].productId);
  expect((await getAuth(`${list}&limit=51`, customer)).status).toBe(400);
  await env.PLATFORM.prepare("INSERT INTO feature_overrides(shop_id,key,enabled) VALUES(?,'favoriteProduct',0)")
    .bind(shop)
    .run();
  expect((await getAuth(sellerPath, owner.headers)).status).toBe(403);
  expect((await get("/products", customer)).status).toBe(403);
  expect(await (await get("/terms")).json()).toMatchObject({ program: null });
  expect(await catalogSql("SELECT action FROM favorite_product_program_events ORDER BY revision")).toEqual(
    ["save", "publish", "save", "disable", "enable"].map((action) => ({ action })),
  );
});

it("validates all IDs without limiting selected assortment to 500 short products", async () => {
  const id = "korzina-demo-test2";
  const path = "/api/seller/favorite-product?store=test2";
  const owner = await sellerFixture(id);
  await shopCatalogSql(
    `WITH RECURSIVE ids(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM ids WHERE n<500)
     INSERT INTO products(id,name,category_id) SELECT 'lot'||n,'Test','bakery' FROM ids`,
    [],
    id,
  );
  const chosen = {
    ...terms,
    assortment: {
      mode: "selected",
      productIds: ["product-01", ...Array.from({ length: 500 }, (_, i) => `lot${i + 1}`)],
    },
  };
  expect((await postAuth(path, { action: "save", expectedRevision: 0, terms: chosen }, owner.headers)).status).toBe(
    200,
  );
  expect(await (await getAuth(path, owner.headers)).json()).toMatchObject({ selectedNames: { lot500: "Test" } });
  expect((await postAuth(path, { action: "publish", expectedRevision: 1, terms: chosen }, owner.headers)).status).toBe(
    200,
  );
});
