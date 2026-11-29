import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogStub, shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);

it("assigns a stable opaque shop-scoped identity to order subjects, including after guest merge", async () => {
  const shop = "korzina-demo-test2";
  await shopCatalogSql(
    `INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES
    (8001,'guest:private',1,'placed','unpaid','{}'),
    (8002,'guest:private',2,'cancelled','unpaid','{}')`,
    [],
    shop,
  );
  await runInDurableObject(catalogStub(shop), (_instance, ctx) => {
    const find = (subject: string) =>
      ctx.storage.sql.exec<{ id: string }>("SELECT id FROM customer_refs WHERE subject=?", subject).toArray();
    const rows = find("guest:private");
    expect(rows).toHaveLength(1);
    expect(rows[0].id).not.toContain("private");
    ctx.storage.sql.exec("UPDATE orders SET customer='telegram:12345' WHERE customer='guest:private'");
    const merged = find("telegram:12345");
    expect(merged).toHaveLength(1);
    expect(merged[0].id).not.toContain("12345");
    expect(merged[0].id).not.toEqual(rows[0].id);
  });
});
