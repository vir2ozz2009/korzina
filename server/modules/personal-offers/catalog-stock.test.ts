import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("keeps the catalog price correct while stock stays available and crosses zero", async () => {
  const shop = "korzina-demo-test2";
  await shopCatalogSql("UPDATE variants SET visible=1,stock=2,price_minor=12345 WHERE id='sku-01'", [], shop);
  const read = () =>
    shopCatalogSql(
      "SELECT available_price AS price FROM products WHERE id=(SELECT product_id FROM variants WHERE id='sku-01')",
      [],
      shop,
    );
  const before = await read();
  expect(before).not.toEqual([{ price: null }]);
  await shopCatalogSql("UPDATE variants SET stock=1 WHERE id='sku-01'", [], shop);
  expect(await read()).toEqual(before);
  await shopCatalogSql("UPDATE variants SET stock=0 WHERE id='sku-01'", [], shop);
  expect(await read()).not.toEqual(before);
  await shopCatalogSql("UPDATE variants SET stock=NULL WHERE id='sku-01'", [], shop);
  expect(await read()).toEqual(before);
});
