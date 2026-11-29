import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("returns named group outcomes without exposing order details to a manager", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'promotions',1)")
    .bind(shop)
    .run();
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(9851,'telegram:9851',1,'placed','unpaid',?)",
    [JSON.stringify({ ...snapshot, customerName: "Анна", customerNameKey: "анна" })],
    shop,
  );
  const list = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("анна")}`, owner.headers)
  ).json<{ items: { id: string }[] }>();
  const created = await (
    await postAuth(
      "/api/seller/personal-offers/batches?store=test2",
      {
        selection: { type: "ids", ids: [list.items[0].id] },
        offer: {
          goal: "next",
          kind: "automatic",
          discount: { type: "percent", value: 1000 },
          scope: { type: "all" },
          minimumMinor: 0,
          throughDate: null,
        },
      },
      owner.headers,
    )
  ).json<{ id: string; offer: { discount: { value: number } }; currency: string }>();
  expect(created.offer.discount.value).toBe(1000);
  expect(created.currency).toBe("VND");
  const manager = await sellerFixture(shop, "employee", []);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE shop_id=? AND account_id=?")
    .bind(shop, manager.accountId)
    .run();
  const result = await getAuth(`/api/seller/personal-offers/batches/${created.id}/items?store=test2`, manager.headers);
  expect(result.status).toBe(200);
  const body = await result.json<{ items: Record<string, unknown>[] }>();
  expect(body.items[0]).toMatchObject({
    recipientId: list.items[0].id,
    recipientName: "Анна",
    state: "issued",
    offerId: expect.any(String),
  });
  expect(body.items[0]).not.toHaveProperty("lastOrderAt");
});
