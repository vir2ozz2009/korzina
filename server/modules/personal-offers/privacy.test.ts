import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogStub, shopCatalogSql } from "../catalog/testing";
import { promoContext } from "../promo/cart";

beforeAll(setupPlatform);

it("exposes personal candidates only to the intended confirmed customer, never public listings", async () => {
  const shop = "korzina-demo-test2";
  const terms = {
    name: "Личная скидка",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    confirmed: true,
    personalLimit: 1,
  };
  await shopCatalogSql(
    "INSERT INTO promo_offers(id,revision,state,kind,code,terms,actor,updated_at) VALUES('private-test',1,'published','automatic',NULL,?,'test',1)",
    [JSON.stringify(terms)],
    shop,
  );
  await shopCatalogSql(
    "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES('private-test','telegram:111','next',1)",
    [],
    shop,
  );
  await runInDurableObject(catalogStub(shop), (_instance, ctx) => {
    const read = (subject: string, confirmed: boolean, publicOnly = false) =>
      promoContext(
        ctx.storage,
        subject,
        confirmed,
        { code: null, alternative: null },
        Date.now(),
        publicOnly,
      ).candidates.map((candidate) => candidate.id);
    expect(read("telegram:111", true)).toContain("private-test");
    expect(read("telegram:222", true)).not.toContain("private-test");
    expect(read("guest:test", false)).not.toContain("private-test");
    expect(read("telegram:111", true, true)).not.toContain("private-test");
  });
});

it("prices the recipient's personal discount and leaves another buyer's cart unchanged", async () => {
  const shop = "korzina-demo-test2";
  const terms = {
    name: "Личная скидка",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    confirmed: true,
    personalLimit: 1,
  };
  await shopCatalogSql(
    "INSERT INTO promo_offers(id,revision,state,kind,code,terms,actor,updated_at) VALUES('private-price',1,'published','automatic',NULL,?,'test',1)",
    [JSON.stringify(terms)],
    shop,
  );
  await shopCatalogSql(
    "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES('private-price','telegram:333','next',1)",
    [],
    shop,
  );
  await runInDurableObject(catalogStub(shop), async (_instance, ctx) => {
    const { pricePromoCart } = await import("../promo/cart");
    const { cartTotals } = await import("../../../src/shared/cart-totals");
    const line = {
      image: null,
      variantId: "x",
      productId: "x",
      name: "x",
      unit: "шт",
      quantity: 1,
      priceMinor: 100000,
      stock: null,
      available: true,
    };
    const cart = { revision: 1, currency: "VND", ...cartTotals([line]) };
    expect(pricePromoCart(ctx.storage, "telegram:333", true, cart, { code: null, alternative: null }).totalMinor).toBe(
      90000,
    );
    expect(pricePromoCart(ctx.storage, "telegram:444", true, cart, { code: null, alternative: null }).totalMinor).toBe(
      100000,
    );
  });
});

it("treats another customer's personal code like an unknown code", async () => {
  const shop = "korzina-demo-test2";
  const terms = {
    name: "Личная скидка",
    kind: "code",
    code: "PRIVATE123",
    discount: { type: "fixed", value: 5000 },
    scope: { type: "all" },
    confirmed: true,
    personalLimit: 1,
  };
  await shopCatalogSql(
    "INSERT INTO promo_offers(id,revision,state,kind,code,terms,actor,updated_at) VALUES('private-code',1,'published','code','PRIVATE123',?,'test',1)",
    [JSON.stringify(terms)],
    shop,
  );
  await shopCatalogSql(
    "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES('private-code','telegram:555','next',1)",
    [],
    shop,
  );
  await runInDurableObject(catalogStub(shop), async (_instance, ctx) => {
    const { pricePromoCart } = await import("../promo/cart");
    const { cartTotals } = await import("../../../src/shared/cart-totals");
    const cart = {
      revision: 1,
      currency: "VND",
      ...cartTotals([
        {
          image: null,
          variantId: "x",
          productId: "x",
          name: "x",
          unit: "шт",
          quantity: 1,
          priceMinor: 100000,
          stock: null,
          available: true,
        },
      ]),
    };
    const price = (subject: string, code: string) =>
      pricePromoCart(ctx.storage, subject, true, cart, { code, alternative: null });
    expect(price("telegram:555", "PRIVATE123").totalMinor).toBe(95000);
    expect(price("telegram:222", "PRIVATE123").promo?.reason).toBe(price("telegram:222", "UNKNOWN").promo?.reason);
  });
});
