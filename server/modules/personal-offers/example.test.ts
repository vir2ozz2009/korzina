import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("previews a personal offer without creating an order or reserving it", async () => {
  const shop = "korzina-demo-test2";
  const seller = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=10,visible=1 WHERE id='sku-01'",
    [],
    shop,
  );
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(9601,'telegram:9601',1,'placed','unpaid',?)",
    [JSON.stringify({ ...snapshot, customerName: "Пример", customerNameKey: "пример" })],
    shop,
  );
  const list = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("пример")}`, seller.headers)
  ).json<{ items: { id: string }[] }>();
  const sourceUrl = `/api/seller/personal-offers/example-source?store=test2&recipientId=${list.items[0].id}`;
  expect(await (await getAuth(sourceUrl, seller.headers)).json()).toMatchObject({
    lines: [{ variantId: "sku-01", quantity: 1 }],
  });
  const manager = await sellerFixture(shop, "employee", []);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE shop_id=? AND account_id=?")
    .bind(shop, manager.accountId)
    .run();
  expect(await (await getAuth(sourceUrl, manager.headers)).json()).toEqual({ lines: [] });
  const draft = {
    recipientId: list.items[0].id,
    goal: "next",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: null,
  };
  const result = await postAuth(
    "/api/seller/personal-offers/example?store=test2",
    { draft, lines: [{ variantId: "sku-01", quantity: 1 }] },
    seller.headers,
  );
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({ before: { totalMinor: 100000 }, after: { totalMinor: 90000 } });
  expect(await shopCatalogSql("SELECT COUNT(*) AS n FROM orders", [], shop)).toEqual([{ n: 1 }]);
  expect(await shopCatalogSql("SELECT COUNT(*) AS n FROM promo_offers", [], shop)).toEqual([{ n: 0 }]);
});
