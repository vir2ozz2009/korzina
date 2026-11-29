import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogStub, shopCatalogSql } from "../catalog/testing";
import { customerSummaryForSubject } from "./summary";

beforeAll(setupPlatform);

it("summarizes completed purchases after refunds while keeping money behind permission", async () => {
  const shop = "korzina-demo-test2";
  await shopCatalogSql(
    `INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES
    (7001,'guest:summary',1,'completed','paid','{}'),
    (7002,'guest:summary',2,'completed','paid','{}'),
    (7003,'guest:summary',3,'cancelled','unpaid','{}'),
    (7004,'guest:summary',4,'placed','unpaid','{}'),
    (7005,'guest:other',5,'completed','paid','{}')`,
    [],
    shop,
  );
  await shopCatalogSql(
    `INSERT INTO sales_orders(number,completed_at,created_at,day,hour,currency,revenue_minor,incomplete) VALUES
    (7001,100,1,'2026-01-01',1,'VND',800,0),
    (7002,200,2,'2026-01-01',1,'VND',0,0),
    (7005,300,5,'2026-01-01',1,'VND',9999,0)`,
    [],
    shop,
  );
  await runInDurableObject(catalogStub(shop), (_instance, ctx) => {
    const noMoney = customerSummaryForSubject(ctx.storage, "guest:summary", false, "VND");
    expect(noMoney).toMatchObject({
      totalOrders: 4,
      inProgress: 1,
      completed: 2,
      lastCompletedAt: new Date(200).toISOString(),
      historyComplete: true,
    });
    expect(noMoney).not.toHaveProperty("money");
    expect(customerSummaryForSubject(ctx.storage, "guest:summary", true, "VND").money).toEqual({
      purchasesMinor: 800,
      averageMinor: 800,
      currency: "VND",
    });
  });
});
