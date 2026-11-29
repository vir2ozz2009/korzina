import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("lets a manager choose confirmed recipients without order permission or order details", async () => {
  const shop = "korzina-demo-test2";
  const manager = await sellerFixture(shop, "employee", []);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE shop_id=? AND account_id=?")
    .bind(shop, manager.accountId)
    .run();
  const snap = JSON.stringify({ ...snapshot, customerName: "Получатель", customerNameKey: "получатель" });
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(9201,'telegram:9201',1,'placed','unpaid',?),(9202,'guest:9202',2,'placed','unpaid',?)",
    [snap, snap],
    shop,
  );
  expect((await getAuth("/api/seller/customers?store=test2", manager.headers)).status).toBe(403);
  const response = await getAuth(
    `/api/seller/personal-offers/recipients?store=test2&query=${encodeURIComponent("получатель")}`,
    manager.headers,
  );
  expect(response.status).toBe(200);
  const body = await response.json<{ items: { id: string }[] }>();
  expect(body.items).toHaveLength(1);
  expect(JSON.stringify(body)).not.toContain("telegram:9201");
  expect(JSON.stringify(body)).not.toContain("9201");
  expect(JSON.stringify(body)).not.toContain("totalMinor");
});
