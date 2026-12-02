import { expect } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { catalogSql } from "../catalog/testing";
import { buy, setupCheckout } from "../checkout/testing";
import { buyer, confirm, post, sellerPath, shop, terms } from "./testing";

let account = 220210;
export async function favoritePricingFixture(newTerms: object = {}) {
  await catalogSql("DELETE FROM settings WHERE key='favorite_product_program'");
  await catalogSql("DELETE FROM favorite_product_program_events");
  await setupCheckout();
  await catalogSql("UPDATE catalog_state SET currency='RUB'");
  await catalogSql(
    "UPDATE variants SET price_minor=10000,old_price_minor=NULL,stock=NULL WHERE id IN ('sku-01','sku-02')",
  );
  const id = account++;
  const actor = await buyer(id);
  const owner = await sellerFixture(shop);
  const publish = (revision: number, rateBps = 2000) =>
    postAuth(
      sellerPath,
      { action: "publish", expectedRevision: revision, terms: { ...terms, ...newTerms, rateBps } },
      owner.headers,
    );
  expect((await publish(0)).status).toBe(200);
  expect((await post("", await confirm("sku-01", actor), actor)).status).toBe(200);
  const read = async () => (await getAuth("/api/cart?shop=lavka", actor)).json<Cart>();
  const add = await buy("cart", { variantId: "sku-01", quantity: 2, expectedRevision: 0 }, actor.Cookie);
  expect(await add.json()).toMatchObject({
    totalMinor: 16000,
    favoriteProduct: { activeProductId: "product-01", programRevision: 1, choiceRevision: 1 },
  });
  expect(
    (await buy("receiving", { receiving: { mode: "pickup" }, expectedRevision: 1, complete: true }, actor.Cookie))
      .status,
  ).toBe(200);
  return { actor, subject: `telegram:${id}`, owner, publish, read };
}
