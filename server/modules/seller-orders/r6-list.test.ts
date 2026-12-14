import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { getAuth, sellerFixture } from "../../testing/auth";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { catalogStub, shopCatalogSql } from "../catalog/testing";
import { sellerOrders } from "./list";

beforeAll(async () => {
  await setupPlatform();
  await seed();
});
const shop = "korzina-demo-test2";
async function seed() {
  const data = JSON.stringify({ ...snapshot, currency: "RUB", customerName: "Р6", totalMinor: 184000 });
  await shopCatalogSql(
    `WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<560)
    INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot)
    SELECT 6000+i,'guest:r6',0,
      CASE WHEN i>60 THEN 'completed' WHEN i%4=0 THEN 'placed' WHEN i%4=1 THEN 'handed' WHEN i%4=2 THEN 'accepted' ELSE 'ready' END,
      'unpaid',json_set(?, '$.time', CASE WHEN i%9=0 THEN NULL ELSE json_object('date',CASE WHEN i>60 THEN '2020-01-01' ELSE '2099-12-14' END,'slotId',CASE WHEN i%3=0 THEN '12:00-14:00' ELSE '14:00-16:00' END) END)
    FROM n`,
    [data],
    shop,
  );
}

it("Р6 Т-02/18: active pages share one receiving/number order; old cursor, rev, money, scope and shops stay isolated", async () => {
  const owner = await sellerFixture(shop);
  const read = async (query = "") => {
    const response = await getAuth(`/api/seller/orders?store=test2${query}`, owner.headers);
    expect(response.ok, await response.clone().text()).toBe(true);
    return response.json<
      ReturnType<typeof sellerOrders> & {
        orders: { number: number; receivingAt: string; stage: string }[];
        cursor?: string;
      }
    >();
  };
  const first = await read();
  const pages = [first];
  while (pages.at(-1)?.cursor) pages.push(await read(`&cursor=${encodeURIComponent(pages.at(-1)?.cursor ?? "")}`));
  const rows = pages.flatMap((page) => page.orders);
  expect(rows).toHaveLength(60);
  expect(new Set(rows.map((row) => row.number)).size).toBe(60);
  expect(rows.map((row) => row.number)).toEqual(
    [...rows]
      .sort((a, b) => (a.receivingAt || "9999").localeCompare(b.receivingAt || "9999") || a.number - b.number)
      .map((row) => row.number),
  );
  expect(new Set(first.orders.map((row) => row.stage)).size).toBe(4);
  const parsed = JSON.parse(decodeURIComponent(first.cursor ?? "")) as [number, string, number, string, number];
  const fingerprint = JSON.parse(parsed[1]) as unknown[];
  fingerprint.pop();
  const old = encodeURIComponent(JSON.stringify([parsed[0], JSON.stringify(fingerprint), ...parsed.slice(2)]));
  const reject = (query: string, headers = owner.headers) =>
    getAuth(`/api/seller/orders?store=test2&cursor=${encodeURIComponent(first.cursor ?? "")}${query}`, headers);
  expect(
    (await getAuth(`/api/seller/orders?store=test2&cursor=${encodeURIComponent(old)}`, owner.headers)).status,
  ).toBe(400);
  expect((await reject("&method=delivery")).status).toBe(400);
  const staff = await sellerFixture(shop, "employee", ["orders"]);
  expect((await reject("", staff.headers)).status).toBe(400);
  const noMoney = await getAuth("/api/seller/orders?store=test2", staff.headers);
  expect((await noMoney.json<{ orders: object[] }>()).orders.every((order) => !("totalMinor" in order))).toBe(true);
  const other = await sellerFixture("korzina-demo-lavka");
  expect((await getAuth("/api/seller/orders?store=test2", other.headers)).status).toBe(403);
  const completed = await read("&tab=completed");
  expect(JSON.parse(JSON.parse(decodeURIComponent(completed.cursor ?? ""))[1])).toHaveLength(11);
  expect(completed.orders.map((row) => row.number)).toEqual(
    [...completed.orders]
      .sort((a, b) => b.receivingAt.localeCompare(a.receivingAt) || b.number - a.number)
      .map((row) => row.number),
  );
  const scoped = await read("&day=2020-01-01");
  expect(scoped.orders.some((order) => order.stage === "completed")).toBe(true);
  await shopCatalogSql(
    "UPDATE settings SET value=CAST(value AS INTEGER)+1 WHERE key='seller_orders_revision'",
    [],
    shop,
  );
  expect((await reject("")).status).toBe(400);
});

it("Р6 Т-19: identical active/old fixtures keep 3/1 SQL and rowsRead within the previous ordering budget", async () => {
  const result = await runInDurableObject(catalogStub(shop), (_instance, ctx) => {
    const measure = (baseline: boolean, unchanged = false) => {
      let count = 0,
        rowsRead = 0;
      const plans: string[] = [];
      const sql = {
        exec(query: string, ...bindings: SqlStorageValue[]) {
          if (baseline && query.startsWith("WITH selection"))
            query = `WITH selection AS (
          SELECT number,stage,revision,method,regular,receiving_at AS receivingAt,created_at AS createdAt,name,
          CASE WHEN stage IN ('placed','accepted','ready','handed') THEN
            (SELECT CASE WHEN json_extract(fulfillment_state,'$.composition.by')='buyer'
            THEN json_extract(fulfillment_state,'$.composition.createdAt') END FROM orders WHERE orders.number=seller_order_index.number)
          END AS buyerChangedAt,
          currency,total_minor AS totalMinor,debt_minor AS debtMinor,refund_minor AS refundMinor,payment_status AS paymentStatus,packed,lines,
          CASE stage WHEN 'placed' THEN 0 WHEN 'accepted' THEN 1 WHEN 'ready' THEN 2 WHEN 'handed' THEN 3 ELSE 4 END AS section,
          CASE WHEN receiving_at='' THEN '9999' ELSE receiving_at END AS sort_at,number AS sort_number
          FROM seller_order_index WHERE stage IN ('placed','accepted','ready','handed'))
          SELECT * FROM selection ORDER BY section,sort_at,sort_number LIMIT 21`;
          count++;
          const cursor = ctx.storage.sql.exec(query, ...bindings);
          const rows = cursor.toArray();
          rowsRead += cursor.rowsRead;
          plans.push(
            ...ctx.storage.sql
              .exec<{ detail: string }>(`EXPLAIN QUERY PLAN ${query}`, ...bindings)
              .toArray()
              .map((row) => row.detail),
          );
          return { toArray: () => rows, one: () => rows[0] };
        },
      };
      const storage = { sql } as unknown as DurableObjectStorage;
      const revision = ctx.storage.sql
        .exec<{ rev: number }>("SELECT CAST(value AS INTEGER) AS rev FROM settings WHERE key='seller_orders_revision'")
        .one().rev;
      sellerOrders(
        storage,
        { tab: "active", ...(unchanged ? { rev: revision, cachedMoney: "1" as const } : {}) },
        "UTC",
        true,
      );
      return { count, rowsRead, plans };
    };
    return { before: measure(true), after: measure(false), unchanged: measure(false, true) };
  });
  expect(result.before.count).toBe(3);
  expect(result.after.count).toBe(3);
  expect(result.after.rowsRead).toBeLessThanOrEqual(result.before.rowsRead);
  expect(result.unchanged.count).toBe(1);
  expect(result.unchanged.rowsRead).toBe(1);
  expect(result.after.plans.join("\n")).toContain("seller_orders_stage_time");
  console.log("Р6 SQL budget/plans", JSON.stringify(result));
});
