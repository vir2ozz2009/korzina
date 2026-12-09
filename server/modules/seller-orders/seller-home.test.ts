import { env } from "cloudflare:workers";
import { beforeAll, beforeEach, expect, it } from "vitest";
import type { SellerPackingList, SellerWorkday } from "../../../src/shared/contracts/workday";
import { calendarDate } from "../../../src/shared/datetime";
import { assertSqlBudget } from "../../metrics";
import { getAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, shopRequest } from "../catalog/testing";

beforeAll(setupPlatform);
beforeEach(async () => {
  await catalogSql("UPDATE orders SET status='cancelled' WHERE customer IN ('guest:sell-home','guest:past')");
});
async function strictStaff(permissions: string[]) {
  const staff = await sellerFixture("korzina-demo-lavka", "employee", permissions);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE account_id=?")
    .bind(staff.accountId)
    .run();
  return staff;
}
const add = async (time: snapshotTime = null) =>
  Number(
    (
      await catalogSql(
        "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES('guest:sell-home',?,'placed','pending_review',?) RETURNING number",
        Date.now(),
        JSON.stringify({ ...snapshot, time }),
      )
    )[0].number,
  );
type snapshotTime = { date: string; slotId?: string } | null;
const read = async <T>(path: string, headers: Record<string, string>) => {
  const r = await getAuth(`/api/seller/${path}${path.includes("?") ? "&" : "?"}store=lavka`, headers);
  expect(r.status, await r.clone().text()).toBe(200);
  return r.json<T>();
};
it("SH-23/24/27: payment не дублирует основания и исключает возвраты; сумма, готовность и денежная область совпадают с refund", async () => {
  const { headers } = await sellerFixture("korzina-demo-lavka");
  const nums = await Promise.all(Array.from({ length: 5 }, () => add()));
  for (const [i, n] of nums.entries()) {
    await catalogSql(
      "UPDATE orders SET fulfillment_state=json_set(fulfillment_state,'$.finance.latestPayment.method',?,'$.finance.refund.detailsAt',?) WHERE number=?",
      i === 2 ? "cash" : "transfer",
      i === 0 ? Date.now() : null,
      n,
    );
    await catalogSql(
      "UPDATE seller_order_index SET stage='ready',payment_status=?,debt_minor=?,refund_minor=?,currency=? WHERE number=?",
      i === 1 ? "pending_review" : "unpaid",
      i < 4 ? 100 : 0,
      i < 3 ? 1000 * (i + 1) : i === 4 ? 9000 : 0,
      i === 4 ? "EUR" : "VND",
      n,
    );
  }
  const summary = await read<SellerWorkday>("orders/workday", headers);
  expect(summary).toMatchObject({
    actions: { payment: 1, receipt: 1 },
    refund: { count: 3, totalMinor: 6000, detailsReadyCount: 1, detailsNeededCount: 1, cashCount: 1 },
  });
  const payment = await read<{ orders: { number: number }[] }>("orders?focus=payment", headers);
  expect(payment.orders.map((o) => o.number)).toEqual([nums[3]]);
  const refunds = await read<{ rows: { number: number; amountMinor: number }[] }>("money/tasks?group=refund", headers);
  expect(refunds.rows.map((r) => r.number).sort()).toEqual(nums.slice(0, 3).sort());
  expect(refunds.rows.reduce((v, r) => v + r.amountMinor, 0)).toBe(summary.refund?.totalMinor);
  const result = await shopRequest("seller/orders/workday", headers);
  assertSqlBudget(JSON.parse(result.headers.get("x-korzina-sql") ?? "null"), { sql: 1, rowsWritten: 0 });
  const cached = await shopRequest(`seller/orders/workday?version=${encodeURIComponent(summary.version)}`, headers);
  expect(await cached.json()).toMatchObject({ unchanged: true });
  assertSqlBudget(JSON.parse(cached.headers.get("x-korzina-sql") ?? "null"), { sql: 1, rowsRead: 1, rowsWritten: 0 });
  // Actual details updates bump the existing order revision; no new version mechanism.
  await catalogSql(
    "UPDATE orders SET fulfillment_state=json_set(fulfillment_state,'$.finance.refund.detailsAt',?) WHERE number=?",
    Date.now(),
    nums[1],
  );
  expect(
    (await read<SellerWorkday>(`orders/workday?version=${encodeURIComponent(summary.version)}`, headers)).version,
  ).not.toBe(summary.version);
});
it("SH-18–22/26/27: точный прошлый хвост, страницы по заказам, снимки фасовок, без даты не past; права и бюджет", async () => {
  const { headers } = await sellerFixture("korzina-demo-lavka");
  const summary = await read<SellerWorkday>("orders/workday", headers),
    today = summary.day,
    yesterday = calendarDate(today, -1);
  await catalogSql(
    `WITH RECURSIVE n(v) AS (SELECT 1 UNION ALL SELECT v+1 FROM n WHERE v<52)
 INSERT INTO orders(customer,created_at,status,payment_status,snapshot) SELECT 'guest:past',?,'accepted','confirmed',? FROM n`,
    Date.now(),
    JSON.stringify({ ...snapshot, time: { date: yesterday, slotId: "18:00" } }),
  );
  const noDate = await add();
  const current = await add({ date: today, slotId: "14:00-16:00" });
  const first = await read<SellerPackingList>("orders/packing", headers);
  expect(first).toMatchObject({ todayOrderCount: 2, past: { count: 52, rows: expect.any(Array) } });
  expect(first.past?.rows).toHaveLength(50);
  expect(first.past?.cursor).toBeTruthy();
  expect(first.past?.rows[0]).toMatchObject({
    day: yesterday,
    method: "pickup",
    window: "18:00",
    rows: [{ productId: "product-01", variantId: "sku-01", name: "Томаты", variant: "500 г", quantity: 1 }],
  });
  expect(first.windows.flatMap((w) => w.rows.flatMap((r) => r.orders.map((o) => o.number)))).toEqual(
    expect.arrayContaining([noDate, current]),
  );
  const next = await read<SellerPackingList>(
    `orders/packing?cursor=${encodeURIComponent(first.past?.cursor ?? "")}`,
    headers,
  );
  expect(next.past).toMatchObject({ count: 52, rows: expect.any(Array) });
  expect(next.past?.rows).toHaveLength(2);
  expect(next.past?.cursor).toBeUndefined();
  expect(next.past?.rows.some((n) => first.past?.rows.some((p) => p.number === n.number))).toBe(false);
  expect((await read<SellerPackingList>(`orders/packing?day=${yesterday}`, headers)).past).toBeUndefined();
  const budget = await shopRequest("seller/orders/packing", headers);
  assertSqlBudget(JSON.parse(budget.headers.get("x-korzina-sql") ?? "null"), { sql: 5, rowsWritten: 0 });
  const oldest = first.past?.rows[0].number;
  await catalogSql(
    "UPDATE orders SET fulfillment_state=json_object('packed',json_array('sku-01')) WHERE number=?",
    oldest ?? 0,
  );
  const updated = await read<SellerPackingList>("orders/packing", headers);
  expect(updated.past?.count).toBe(51);
  expect(updated.past?.rows.some((r) => r.number === oldest)).toBe(false);
  expect(
    (
      await getAuth(
        `/api/seller/orders/packing?store=lavka&cursor=${encodeURIComponent(first.past?.cursor ?? "")}`,
        headers,
      )
    ).status,
  ).toBe(400);
  for (const permissions of [["orders"], ["assembly"], ["payments"]]) {
    const staff = await strictStaff(permissions);
    expect((await getAuth("/api/seller/orders/packing?store=lavka", staff.headers)).status).toBe(403);
  }
});
it("SH-25/27: stock считает товары по общим предикатам, одним SQL; без products запрещено", async () => {
  const { headers } = await sellerFixture("korzina-demo-lavka");
  await catalogSql("UPDATE variants SET stock=3 WHERE product_id='product-01'");
  await catalogSql("UPDATE products SET sale_pause='manual' WHERE id='product-02'");
  const stock = await read<{ lowStockCount: number; outOfStockCount: number }>("catalog/stock-summary", headers);
  for (const [filter, key] of [
    ["low_stock", "lowStockCount"],
    ["out_of_stock", "outOfStockCount"],
  ] as const) {
    expect((await read<{ total: number }>(`catalog/products?filter=${filter}`, headers)).total).toBe(stock[key]);
  }
  const budget = await shopRequest("seller/catalog/stock-summary", headers);
  assertSqlBudget(JSON.parse(budget.headers.get("x-korzina-sql") ?? "null"), { sql: 1, rowsWritten: 0 });
  for (const permissions of [[], ["orders"], ["products"]]) {
    const staff = await strictStaff(permissions);
    expect((await getAuth("/api/seller/catalog/stock-summary?store=lavka", staff.headers)).status).toBe(
      permissions.includes("products") ? 200 : 403,
    );
  }
});
