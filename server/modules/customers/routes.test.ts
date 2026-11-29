import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { getAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);

it("lists separate customer identities from current shop orders, without disclosing subjects", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  const denied = await sellerFixture(shop, "employee", ["products"]);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='custom' WHERE shop_id=? AND account_id=?")
    .bind(shop, denied.accountId)
    .run();
  const data = JSON.stringify({
    ...snapshot,
    customerName: "Мария",
    phone: "+7 (912) 345-67-89",
    customerNameKey: "мария",
  });
  await shopCatalogSql(
    `INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES
    (8101,'guest:identity-one',1,'placed','unpaid',?), (8102,'guest:identity-one',2,'cancelled','unpaid',?),
    (8103,'telegram:8181',3,'placed','unpaid',?)`,
    [data, data, data],
    shop,
  );
  const url = "/api/seller/customers?store=test2&query=9123";
  expect((await getAuth(url, denied.headers)).status).toBe(403);
  const response = await getAuth(url, owner.headers);
  expect(response.status).toBe(200);
  const body = await response.json<{ items: Array<{ id: string; phone: string; inProgress: number }> }>();
  expect(body.items).toHaveLength(2);
  expect(body.items.map((item) => item.inProgress)).toEqual([1, 1]);
  expect(body.items.every((item) => /^[0-9a-f]{32}$/u.test(item.id))).toBe(true);
  expect(new Set(body.items.map((item) => item.id)).size).toBe(2);
  expect(JSON.stringify(body)).not.toContain("guest:identity-one");
  expect(JSON.stringify(body)).not.toContain("telegram:8181");
});

it("paginates the whole matching set and rejects a cursor after orders change", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  const data = JSON.stringify({ ...snapshot, customerName: "Ольга", customerNameKey: "ольга" });
  for (let i = 0; i < 12; i++) {
    await shopCatalogSql(
      "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,?,?,?)",
      [8200 + i, `guest:page-${i}`, i + 10, "placed", "unpaid", data],
      shop,
    );
  }
  const url = `/api/seller/customers?store=test2&query=${encodeURIComponent("ольга")}`;
  const first = await (await getAuth(url, owner.headers)).json<{
    items: { id: string }[];
    nextCursor: string;
    totalCount: number;
  }>();
  expect(first.items).toHaveLength(10);
  expect(first.totalCount).toBe(12);
  expect(first.nextCursor).toBeTruthy();
  const second = await (await getAuth(`${url}&cursor=${encodeURIComponent(first.nextCursor)}`, owner.headers)).json<{
    items: { id: string }[];
    totalCount: number;
  }>();
  expect(second.items).toHaveLength(2);
  expect(second.totalCount).toBe(12);
  expect(new Set([...first.items, ...second.items].map((item) => item.id)).size).toBe(12);
  await shopCatalogSql("UPDATE orders SET status='accepted' WHERE number=8201", [], shop);
  expect((await getAuth(`${url}&cursor=${encodeURIComponent(first.nextCursor)}`, owner.headers)).status).toBe(409);
});

it("returns a customer card only within the authorized shop and omits money without payments", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  const ordersOnly = await sellerFixture(shop, "employee", ["orders"]);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='custom' WHERE shop_id=? AND account_id=?")
    .bind(shop, ordersOnly.accountId)
    .run();
  const data = JSON.stringify({ ...snapshot, customerName: "Светлана", customerNameKey: "светлана" });
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,?,?,?)",
    [8300, "guest:card", 1000, "placed", "unpaid", data],
    shop,
  );
  const result = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("светлана")}`, owner.headers)
  ).json<{ items: { id: string }[] }>();
  const id = result.items[0].id;
  const card = await getAuth(`/api/seller/customers/${id}?store=test2`, ordersOnly.headers);
  expect(card.status).toBe(200);
  const body = await card.json<{ customer: { id: string }; summary: Record<string, unknown> }>();
  expect(body.customer.id).toBe(id);
  expect(body.summary).toMatchObject({ totalOrders: 1, inProgress: 1 });
  expect(body.summary).not.toHaveProperty("money");
  expect((await getAuth(`/api/seller/customers/not-found?store=test2`, owner.headers)).status).toBe(404);
});

it("links an order to its shop-scoped customer without exposing the subject", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  const data = JSON.stringify({ ...snapshot, customerName: "Покупатель" });
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,?,?,?)",
    [8401, "telegram:8401", 1000, "placed", "unpaid", data],
    shop,
  );
  const order = await getAuth("/api/seller/orders/8401?store=test2", owner.headers);
  expect(order.status).toBe(200);
  const body = await order.json<{ customerId: string }>();
  expect(body.customerId).toMatch(/^[0-9a-f]{32}$/);
  const card = await getAuth(`/api/seller/customers/${body.customerId}?store=test2`, owner.headers);
  expect(card.status).toBe(200);
});

it("lists only the selected customer's orders with the requested state", async () => {
  const shop = "korzina-demo-test2";
  const owner = await sellerFixture(shop);
  const data = JSON.stringify({ ...snapshot, customerName: "Ирина", customerNameKey: "ирина" });
  await shopCatalogSql(
    `INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES
    (8501,'guest:history',1,'placed','unpaid',?),
    (8502,'guest:history',2,'cancelled','unpaid',?),
    (8503,'guest:other-history',3,'placed','unpaid',?)`,
    [data, data, data],
    shop,
  );
  const list = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("ирина")}`, owner.headers)
  ).json<{ items: { id: string }[] }>();
  const cards = await Promise.all(
    list.items.map(async ({ id }) => ({
      id,
      card: await (await getAuth(`/api/seller/customers/${id}?store=test2`, owner.headers)).json<{
        summary: { totalOrders: number };
      }>(),
    })),
  );
  const customer = cards.find((x) => x.card.summary.totalOrders === 2);
  expect(customer).toBeTruthy();
  const response = await getAuth(
    `/api/seller/customers/${customer?.id}/orders?store=test2&filter=active`,
    owner.headers,
  );
  expect(response.status).toBe(200);
  const page = await response.json<{ items: { number: number }[] }>();
  expect(page.items.map((item) => item.number)).toEqual([8501]);
});

it("returns the verified Telegram username on the order and customer card", async () => {
  const shop = "korzina-demo-test2";
  const seller = await sellerFixture(shop);
  const data = JSON.stringify({ ...snapshot, customerName: "Ник", customerNameKey: "ник" });
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,? ,1,'placed','unpaid',?)",
    [9301, "telegram:9301", data],
    shop,
  );
  await shopCatalogSql("INSERT INTO carts(customer,telegram_username) VALUES('telegram:9301','test_nick')", [], shop);
  const order = await (await getAuth("/api/seller/orders/9301?store=test2", seller.headers)).json<{
    customerId: string;
    telegramUsername: string;
  }>();
  expect(order.telegramUsername).toBe("test_nick");
  const card = await (await getAuth(`/api/seller/customers/${order.customerId}?store=test2`, seller.headers)).json<{
    customer: { telegramUsername: string };
  }>();
  expect(card.customer.telegramUsername).toBe("test_nick");
  const list = await (
    await getAuth(`/api/seller/customers?store=test2&query=${encodeURIComponent("ник")}`, seller.headers)
  ).json<{
    items: { telegramUsername: string | null }[];
  }>();
  expect(list.items[0].telegramUsername).toBe("test_nick");
});
