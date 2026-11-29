import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("replaces a permanent discount atomically and replays the same result", async () => {
  const shop = "korzina-demo-test2";
  const seller = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(9401,'telegram:9401',1,'placed','unpaid',?)",
    [JSON.stringify({ ...snapshot, customerName: "Замена", customerNameKey: "замена" })],
    shop,
  );
  const list = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("замена")}`, seller.headers)
  ).json<{ items: { id: string }[] }>();
  const input = {
    recipientId: list.items[0].id,
    goal: "permanent",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: null,
  };
  const original = await (await postAuth("/api/seller/personal-offers?store=test2", input, seller.headers)).json<{
    id: string;
    revision: number;
  }>();
  const key = crypto.randomUUID();
  const body = {
    ...input,
    discount: { type: "percent", value: 1500 },
    replaceId: original.id,
    expectedRevision: original.revision,
  };
  const send = () =>
    postAuth("/api/seller/personal-offers?store=test2", body, { ...seller.headers, "Idempotency-Key": key });
  const response = await send();
  expect(response.status).toBe(200);
  const replacement = await response.json<{ id: string }>();
  expect(replacement.id).not.toBe(original.id);
  expect(await (await send()).json()).toEqual(replacement);
  expect(
    await shopCatalogSql(
      "SELECT state,COUNT(*) AS n FROM promo_offers p JOIN personal_offer_links l ON l.offer_id=p.id WHERE l.customer='telegram:9401' GROUP BY state ORDER BY state",
      [],
      shop,
    ),
  ).toEqual([
    { state: "disabled", n: 1 },
    { state: "published", n: 1 },
  ]);
});

it("keeps the old permanent discount active when replacement validation fails", async () => {
  const shop = "korzina-demo-test2";
  const seller = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(9402,'telegram:9402',1,'placed','unpaid',?)",
    [JSON.stringify({ ...snapshot, customerName: "Ошибка", customerNameKey: "ошибка" })],
    shop,
  );
  const list = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("ошибка")}`, seller.headers)
  ).json<{ items: { id: string }[] }>();
  const input = {
    recipientId: list.items[0].id,
    goal: "permanent",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: null,
  };
  const original = await (await postAuth("/api/seller/personal-offers?store=test2", input, seller.headers)).json<{
    id: string;
    revision: number;
  }>();
  const response = await postAuth(
    "/api/seller/personal-offers?store=test2",
    { ...input, throughDate: "2020-01-01", replaceId: original.id, expectedRevision: original.revision },
    seller.headers,
  );
  expect(response.status).toBe(400);
  expect(await shopCatalogSql("SELECT state,revision FROM promo_offers WHERE id=?", [original.id], shop)).toEqual([
    { state: "published", revision: original.revision },
  ]);
});
