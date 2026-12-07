import { expect, it } from "vitest";
import { assertSqlBudget } from "../../metrics";
import { catalogRequest } from "../catalog/testing";
import { seed, setupReviews } from "./testing";

setupReviews();
it("О-17: live ratings preserve the existing ≤2 SQL / ≤2 rows per SKU budget", async () => {
  await seed("budget", 5);
  for (const ids of ["sku-01", "sku-01,sku-02", "missing"]) {
    const response = await catalogRequest(`live?ids=${ids}`);
    expect(response.status).toBe(200);
    const metric = JSON.parse(response.headers.get("x-korzina-sql") ?? "null");
    assertSqlBudget(metric, { sql: 2, rowsRead: 2 * ids.split(",").length, rowsWritten: 0 });
  }
});
