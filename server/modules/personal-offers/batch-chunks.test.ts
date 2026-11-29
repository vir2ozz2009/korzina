import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("processes a frozen group in chunks without including later customers", async () => {
  const shop = "korzina-demo-test2";
  const seller = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  const snap = JSON.stringify({ ...snapshot, customerName: "Партия51", customerNameKey: "партия51" });
  await shopCatalogSql(
    `WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<51)
 INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) SELECT 9000+x,'telegram:batch'||x,x,'placed','unpaid',? FROM n`,
    [snap],
    shop,
  );
  const input = {
    selection: { type: "all", inactiveDays: null, query: "партия51" },
    offer: {
      goal: "next",
      kind: "automatic",
      discount: { type: "percent", value: 500 },
      scope: { type: "all" },
      minimumMinor: 0,
      throughDate: null,
    },
  };
  const created = await postAuth("/api/seller/personal-offers/batches?store=test2", input, seller.headers);
  expect(created.status).toBe(200);
  const first = await created.json<{ id: string }>();
  expect(first).toMatchObject({ issued: 50, pending: 1, total: 51 });
  const firstItems = await (
    await getAuth(`/api/seller/personal-offers/batches/${first.id}/items?store=test2`, seller.headers)
  ).json<{ items: unknown[]; nextCursor: string }>();
  expect(firstItems.items).toHaveLength(50);
  const lastItems = await (
    await getAuth(
      `/api/seller/personal-offers/batches/${first.id}/items?store=test2&cursor=${encodeURIComponent(firstItems.nextCursor)}`,
      seller.headers,
    )
  ).json<{ items: unknown[] }>();
  expect(lastItems.items).toHaveLength(1);
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(9100,'telegram:later',100,'placed','unpaid',?)",
    [snap],
    shop,
  );
  const next = await postAuth(`/api/seller/personal-offers/batches/${first.id}/run?store=test2`, {}, seller.headers);
  expect(next.status).toBe(200);
  expect(await next.json()).toMatchObject({ issued: 51, pending: 0, total: 51 });
  const read = await getAuth(`/api/seller/personal-offers/batches/${first.id}?store=test2`, seller.headers);
  expect(await read.json()).toMatchObject({ issued: 51, total: 51 });
});

it("rejects an outdated selection before creating a batch", async () => {
  const shop = "korzina-demo-test2";
  const seller = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  const before = await shopCatalogSql("SELECT COUNT(*) AS n FROM personal_issue_batches", [], shop);
  const payload = {
    selection: { type: "all", inactiveDays: null, query: "", revision: "outdated" },
    offer: {
      goal: "next",
      kind: "automatic",
      discount: { type: "percent", value: 500 },
      scope: { type: "all" },
      minimumMinor: 0,
      throughDate: null,
    },
  };
  const response = await postAuth("/api/seller/personal-offers/batches?store=test2", payload, seller.headers);
  expect(response.status).toBe(409);
  expect(await shopCatalogSql("SELECT COUNT(*) AS n FROM personal_issue_batches", [], shop)).toEqual(before);
});
