import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import type { CartCommandInput } from "../../../src/shared/contracts/cart";
import { setupPlatform } from "../../testing/platform";
import { changeCart, readCart } from "../cart/service";
import { catalogStub, shopCatalogSql } from "../catalog/testing";
import { personalCartOffers } from "./cart-list";

beforeAll(setupPlatform);

it("persists a buyer's selected personal offer and returns to automatic choice", async () => {
  const shop = "korzina-demo-test2";
  const subject = "telegram:9876";
  await shopCatalogSql(
    "UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=10,visible=1 WHERE id='sku-01'",
    [],
    shop,
  );
  for (const [id, value] of [
    ["five", 500],
    ["ten", 1000],
  ] as const) {
    const terms = {
      name: "Личная скидка",
      kind: "automatic",
      discount: { type: "percent", value },
      scope: { type: "all" },
      confirmed: true,
      personalLimit: 1,
    };
    await shopCatalogSql(
      "INSERT INTO promo_offers(id,revision,state,kind,code,terms,actor,updated_at) VALUES(?,1,'published','automatic',NULL,?,'test',1)",
      [id, JSON.stringify(terms)],
      shop,
    );
    await shopCatalogSql(
      "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES(?,?,'next',1)",
      [id, subject],
      shop,
    );
  }
  await runInDurableObject(catalogStub(shop), (_instance, ctx) => {
    const source = { id: shop, promotions: true, mediaOrigin: "https://demo.korzina.app" };
    const send = (body: unknown) =>
      changeCart(ctx.storage, subject, source, body as CartCommandInput, {
        key: crypto.randomUUID(),
        fingerprint: crypto.randomUUID(),
      });
    const added = send({ variantId: "sku-01", quantity: 1, expectedRevision: 0 });
    expect(added.totalMinor).toBe(90000);
    expect(
      personalCartOffers(ctx.storage, subject, added, Date.now()).map(({ id, savingsMinor }) => [id, savingsMinor]),
    ).toEqual(
      expect.arrayContaining([
        ["five", 5000],
        ["ten", 10000],
      ]),
    );
    expect(personalCartOffers(ctx.storage, "guest:another", added, Date.now())).toEqual([]);
    const selected = send({ personalOfferId: "five", expectedRevision: added.revision });
    expect(selected.totalMinor).toBe(95000);
    expect(readCart(ctx.storage, subject, source).totalMinor).toBe(95000);
    const reset = send({ personalOfferId: null, expectedRevision: selected.revision });
    expect(reset.totalMinor).toBe(90000);
  });
});

it("clears a selection that is revoked and returns to automatic pricing", async () => {
  const shop = "korzina-demo-test2";
  const subject = "telegram:9877";
  await shopCatalogSql(
    "UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=10,visible=1 WHERE id='sku-01'",
    [],
    shop,
  );
  for (const [id, value] of [
    ["five-revoked", 500],
    ["ten-active", 1000],
  ] as const) {
    const terms = {
      name: "Личная скидка",
      kind: "automatic",
      discount: { type: "percent", value },
      scope: { type: "all" },
      confirmed: true,
      personalLimit: 1,
    };
    await shopCatalogSql(
      "INSERT INTO promo_offers(id,revision,state,kind,code,terms,actor,updated_at) VALUES(?,1,'published','automatic',NULL,?,'test',1)",
      [id, JSON.stringify(terms)],
      shop,
    );
    await shopCatalogSql(
      "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES(?,?,'next',1)",
      [id, subject],
      shop,
    );
  }
  await runInDurableObject(catalogStub(shop), (_instance, ctx) => {
    const source = { id: shop, promotions: true, mediaOrigin: "https://demo.korzina.app" };
    const send = (body: unknown) =>
      changeCart(ctx.storage, subject, source, body as CartCommandInput, {
        key: crypto.randomUUID(),
        fingerprint: crypto.randomUUID(),
      });
    const added = send({ variantId: "sku-01", quantity: 1, expectedRevision: 0 });
    send({ personalOfferId: "five-revoked", expectedRevision: added.revision });
    ctx.storage.sql.exec("UPDATE promo_offers SET state='disabled' WHERE id='five-revoked'");
    const updated = readCart(ctx.storage, subject, source);
    expect(updated.totalMinor).toBe(90000);
    expect(updated.promo).toMatchObject({ personalSelectionUnavailable: true });
    expect(
      ctx.storage.sql
        .exec<{ id: string | null }>("SELECT selected_personal_offer AS id FROM carts WHERE customer=?", subject)
        .one().id,
    ).toBeNull();
  });
});
