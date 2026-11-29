import { beforeAll, expect, it } from "vitest";
import { getAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("filters by days since the last completed purchase, excluding guests and non-buyers", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  const now = Date.now();
  const terms = JSON.stringify({ ...snapshot, customerName: "Тест", customerNameKey: "тест" });
  for (const [number, subject] of [
    [8801, "telegram:old"],
    [8802, "telegram:new"],
    [8803, "guest:old"],
    [8804, "telegram:uncompleted"],
  ] as const) {
    await shopCatalogSql(
      "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,?,?,?)",
      [number, subject, now, number === 8804 ? "placed" : "completed", "unpaid", terms],
      shop,
    );
  }
  for (const [number, days] of [
    [8801, 100],
    [8802, 2],
    [8803, 100],
  ] as const) {
    await shopCatalogSql(
      "INSERT INTO buyer_order_events(order_number,actor,event,created_at) VALUES(?,'seller','order.complete',?)",
      [number, now - days * 86400000],
      shop,
    );
  }
  const response = await getAuth("/api/seller/customers?store=test2&inactiveDays=30", owner.headers);
  expect(response.status).toBe(200);
  const data = await response.json<{ items: { id: string }[] }>();
  expect(data.items).toHaveLength(1);
  const invalid = await getAuth("/api/seller/customers?store=test2&inactiveDays=1.5", owner.headers);
  expect(invalid.status).toBe(400);
});
