import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { favoritePricingFixture as fixture } from "./pricing-fixture";
import { get, terms } from "./testing";

beforeAll(setupPlatform);
it("ЛТ-18/20 персональные цены одной проекцией, пример работает с полями черновика без записи", async () => {
  const { actor, owner, read } = await fixture();
  const prices = await get("/prices", actor);
  expect(prices.status).toBe(200);
  expect(prices.headers.get("Cache-Control")).toContain("no-store");
  expect(await prices.json()).toMatchObject({
    favoriteProduct: { currentProductId: "product-01" },
    product: {
      productId: "product-01",
      variants: expect.arrayContaining([
        expect.objectContaining({ id: "sku-01", expectedMinor: 8000, reason: "favorite" }),
      ]),
    },
  });
  const catalog = "/api/catalog/products/product-01?shop=lavka";
  const anonymous = await getAuth(catalog);
  const personalized = await getAuth(catalog, actor);
  expect(anonymous.status).toBe(200);
  expect(await personalized.json()).toEqual(await anonymous.json());
  expect((await get("/prices")).status).toBe(401);
  await catalogSql(
    "INSERT OR REPLACE INTO settings(key,value) VALUES('cashback_program',?)",
    JSON.stringify({ revision: 1, status: "active", draft: null, published: { rateBps: 500, limitBps: 2000 } }),
  );
  const [{ id: regular }] = await catalogSql(
    "SELECT id FROM variants WHERE product_id!='product-01' AND visible AND product_available AND NOT product_paused AND sale_pause IS NULL LIMIT 1",
  );
  await catalogSql("UPDATE variants SET price_minor=10000,old_price_minor=NULL,stock=NULL WHERE id=?", regular);
  const sample = await postAuth(
    "/api/seller/favorite-product/example?store=lavka",
    {
      terms: { ...terms, rateBps: 3000 },
      productId: "product-01",
      lines: [
        { variantId: "sku-01", quantity: 2 },
        { variantId: regular, quantity: 1 },
      ],
      cashback: { balanceMinor: 35000, spend: true, amountMinor: 2000 },
      receiving: "pickup",
      participates: true,
      selected: true,
    },
    owner.headers,
  );
  expect(sample.status).toBe(200);
  expect(await sample.json()).toMatchObject({
    cart: { totalMinor: 24000 },
    quote: { eligibleMinor: 24000, spendMinor: 2000, earnMinor: 0 },
    totalMinor: 22000,
    deliveryMinor: 0,
    assignment: { productId: "product-01" },
  });
  await catalogSql(
    "UPDATE settings SET value=json_set(value,'$.delivery.mode','text','$.delivery.tariff',json('{\"kind\":\"fixed\",\"feeMinor\":3000}')) WHERE key='fulfillment'",
  );
  const example = (withoutDiscounts: boolean) =>
    postAuth(
      "/api/seller/favorite-product/example?store=lavka",
      {
        terms,
        productId: "product-01",
        selected: true,
        participates: true,
        lines: [
          { variantId: "sku-01", quantity: 2 },
          { variantId: regular, quantity: 1 },
        ],
        receiving: "delivery",
        personalRateBps: 1000,
        cashback: { balanceMinor: 35000, spend: true, amountMinor: null, withoutDiscounts },
      },
      owner.headers,
    );
  const normal = await example(false);
  expect(await normal.json()).toMatchObject({
    deliveryMinor: 3000,
    assignment: { productId: "product-01" },
    cart: { adjustments: expect.arrayContaining([expect.objectContaining({ sourceId: "favorite-example:personal" })]) },
  });
  const alternative = await example(true);
  expect(alternative.status).toBe(200);
  expect(await alternative.json()).toMatchObject({
    deliveryMinor: 3000,
    totalMinor: 23000,
    quote: { spendMinor: 5000, withoutDiscounts: false },
    assignment: { productId: "product-01" },
  });
  expect(await read()).toMatchObject({ totalMinor: 16000, favoriteProduct: { programRevision: 1, choiceRevision: 1 } });
});
