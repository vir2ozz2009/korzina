import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { placeFixtureOrder, proof } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, catalogStub } from "../catalog/testing";
import { sellerStockSummary } from "../seller-catalog/products-read";
import { sellerWorkday } from "./workday";
import { sellerPacking } from "./workday-packing";

beforeAll(setupPlatform);
it("SH-27: планы фактических выборок используют существующие индексы даты/возвратов/фасовок/фото", async () => {
  const buyer = "guest:plans";
  const n = await placeFixtureOrder(buyer, await proof(buyer, "attached"));
  await catalogSql(
    "UPDATE orders SET snapshot=json_set(snapshot,'$.time',json_object('date','2026-12-08')) WHERE number=?",
    n,
  );
  const plans = await runInDurableObject(catalogStub(), (_instance, ctx) => {
    const queries: { sql: string; bindings: SqlStorageValue[] }[] = [];
    const storage = new Proxy(ctx.storage, {
      get(target, key) {
        if (key !== "sql") return Reflect.get(target, key, target);
        return new Proxy(target.sql, {
          get(sql, property) {
            if (property !== "exec") return Reflect.get(sql, property, sql);
            return (query: string, ...bindings: SqlStorageValue[]) => {
              queries.push({ sql: query, bindings });
              return sql.exec(query, ...bindings);
            };
          },
        });
      },
    });
    sellerWorkday({ storage, timeZone: "UTC", now: Date.parse("2026-12-09T13:20:00Z") }, true);
    sellerPacking(storage, "UTC", Date.parse("2026-12-09T13:20:00Z"), undefined, undefined, {
      shopId: "korzina-demo-lavka",
      origin: "https://example.test",
    });
    sellerStockSummary(storage);
    return queries.map((q) => ({
      sql: q.sql.slice(0, 60),
      plan: ctx.storage.sql
        .exec<{ detail: string }>(`EXPLAIN QUERY PLAN ${q.sql}`, ...q.bindings)
        .toArray()
        .map((r) => r.detail),
    }));
  });
  const details = plans.flatMap((p) => p.plan).join("\n");
  expect(details).toContain("seller_orders_stage_time");
  expect(details).toContain("seller_money_refund");
  expect(details).toMatch(/SEARCH v USING INDEX/);
  expect(details).toMatch(/SEARCH pp USING/);
  console.log("SH-27 · фактические планы", JSON.stringify(plans));
});

it("SH-26: полночь магазина меняет today/past; заказ без даты не становится прошлым", async () => {
  const buyer = "guest:midnight";
  const current = await placeFixtureOrder(buyer, await proof(buyer, "attached"));
  const noDate = await placeFixtureOrder(buyer, await proof(buyer, "attached"));
  await catalogSql(
    "UPDATE orders SET snapshot=json_set(snapshot,'$.time',json_object('date','2026-12-09')) WHERE number=?",
    current,
  );
  const result = await runInDurableObject(catalogStub(), (_instance, ctx) => [
    sellerPacking(ctx.storage, "UTC", Date.parse("2026-12-09T23:59:00Z")),
    sellerPacking(ctx.storage, "UTC", Date.parse("2026-12-10T00:00:00Z")),
  ]);
  expect(result[0].today).toBe("2026-12-09");
  expect(result[1].today).toBe("2026-12-10");
  expect(result[0].past?.rows.some((o) => o.number === current)).toBe(false);
  expect(result[1].past?.rows.some((o) => o.number === current)).toBe(true);
  expect(result[1].past?.rows.some((o) => o.number === noDate)).toBe(false);
});
