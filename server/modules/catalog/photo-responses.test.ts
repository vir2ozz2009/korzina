import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import type { RepeatPreview } from "../../../src/shared/contracts/buyer-order";
import type { CatalogImage } from "../../../src/shared/contracts/catalog";
import type { OrderResult } from "../../../src/shared/contracts/checkout";
import type { BuyerCompositionQuote } from "../../../src/shared/contracts/order-changes";
import type { SellerPackingList } from "../../../src/shared/contracts/workday";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { buy, customer, getQuote, setupCheckout } from "../checkout/testing";
import { catalogSql } from "./testing";

beforeAll(async () => {
  await setupPlatform();
  await setupCheckout();
});
type Row = { id?: string; variantId?: string; image: CatalogImage | null };
type Page = { items: Row[] };
async function read<T>(path: string, headers: HeadersInit = {}) {
  const response = await getAuth(`/api/${path}${path.includes("?") ? "&" : "?"}shop=lavka`, headers);
  expect(response.status, path).toBe(200);
  return response.json<T>();
}

it("BUG-035: фото с кадром есть во всех ответах с товарными строками; отсутствие явно null, магазины изолированы", async () => {
  const { headers } = await sellerFixture("korzina-demo-lavka");
  await env.PLATFORM.prepare(
    "INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES('korzina-demo-lavka','promotions',1)",
  ).run();
  await env.PLATFORM.prepare(
    "INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES('korzina-demo-lavka','cashback',1)",
  ).run();
  const id = crypto.randomUUID();
  await catalogSql(
    `INSERT INTO media(id,owner,purpose,status,ready,bytes,mime,request_key,fingerprint,created_at,crop_position,width,height)
    VALUES(?,'test','product','attached',1,30,'image/webp',?,'local',?,'{"x":0.2,"y":0.7}',1200,900)`,
    id,
    id,
    Date.now(),
  );
  await catalogSql("UPDATE product_photos SET media_id=? WHERE product_id='product-01'", id);
  await catalogSql("UPDATE variants SET stock=20,price_minor=8000,old_price_minor=10000 WHERE id='sku-01'");
  const image = (row: Row | undefined, label: string, relative = false) => {
    expect(row, label).toBeDefined();
    expect(row, label).toHaveProperty("image");
    expect(row?.image, label).toMatchObject({
      src: `${relative ? "" : env.MEDIA_PUBLIC_URL}/korzina-demo-lavka/${id}/original-800.webp`,
      original: { src: `${relative ? "" : env.MEDIA_PUBLIC_URL}/korzina-demo-lavka/${id}/original.webp` },
      cropPosition: { x: 0.2, y: 0.7 },
    });
    expect(row?.image?.srcSet, label).toContain("160w");
  };
  for (const path of ["catalog/document", "catalog/page?scope=all", "catalog/search?q=Томаты", "catalog/sales"]) {
    image(
      (await read<Page>(path)).items.find((r) => r.id === "product-01"),
      path,
      true,
    );
  }
  const grouped = await postAuth("/api/catalog/shopping-search?shop=lavka", { q: "Томаты,огурцы" });
  expect(grouped.status).toBe(200);
  image(
    (await grouped.json<Page>()).items.find((r) => r.id === "product-01"),
    "shopping search",
    true,
  );
  const product = await read<{ images: CatalogImage[] }>("catalog/products/product-01");
  image({ image: product.images[0] }, "product gallery");
  const promo = await postAuth(
    "/api/seller/promotions?store=lavka",
    {
      action: "publish",
      revision: 0,
      terms: {
        name: "Фото набора",
        kind: "automatic",
        confirmed: false,
        discount: { type: "fixed", value: 0 },
        scope: { type: "all" },
        group: {
          type: "bundle",
          priceMinor: 1000,
          limit: 2,
          components: [
            { variantId: "sku-01", quantity: 1 },
            { variantId: "sku-03", quantity: 1 },
          ],
        },
      },
    },
    headers,
  );
  expect(promo.status).toBe(200);
  const bundles = await read<{ items: { components: Row[] }[] }>("catalog/bundles");
  image(
    bundles.items[0]?.components.find((r) => r.variantId === "sku-01"),
    "bundle",
    true,
  );
  const prices = await read<{ prices: Row[] }>("seller/promotions?store=lavka", headers);
  image(
    prices.prices.find((r) => r.variantId === "sku-01"),
    "seller promo price",
  );
  const example = await postAuth(
    "/api/seller/cashback/example?store=lavka",
    {
      terms: { rateBps: 500, limitBps: 2000 },
      availableMinor: 0,
      selection: { mode: "earn", amountMinor: null },
      lines: [{ variantId: "sku-01", quantity: 1 }],
    },
    headers,
  );
  expect(example.status).toBe(200);
  const demo = await example.json<{ cart: { lines: Row[] }; catalog: Row[] }>();
  image(demo.cart.lines[0], "seller cashback example");
  image(
    demo.catalog.find((r) => r.variantId === "sku-01"),
    "seller cashback picker",
  );
  const Cookie = await customer("sku-01");
  const buyer = { Cookie };
  const favor = await postAuth("/api/favorites/merge?shop=lavka", { ids: ["product-01"] }, buyer);
  expect(favor.status).toBe(200);
  const favoriteTiles = await postAuth("/api/favorites/tiles?shop=lavka", { ids: ["product-01"] }, buyer);
  expect(favoriteTiles.status).toBe(200);
  image(
    (await favoriteTiles.json<Page>()).items.find((r) => r.id === "product-01"),
    "favorites",
    true,
  );
  image((await read<{ lines: Row[] }>("cart", buyer)).lines[0], "cart");
  const quote = await getQuote(Cookie);
  image(quote.lines[0], "quote");
  const placed = await buy("checkout", { quoteRevision: quote.quoteRevision, payment: "cash" }, Cookie);
  expect(placed.status).toBe(201);
  const order = await placed.json<OrderResult>();
  image(order.lines[0], "checkout");
  const [{ snapshot: original }] = await catalogSql("SELECT snapshot FROM orders WHERE number=?", order.number);
  image((await read<{ lines: Row[] }>(`orders/${order.number}`, buyer)).lines[0], "buyer order");
  image((await read<{ lines: Row[] }>(`seller/orders/${order.number}?store=lavka`, headers)).lines[0], "seller order");
  const repeat = await read<RepeatPreview>(`orders/${order.number}/repeat`, buyer);
  image(repeat.lines[0], "repeat preview");
  const repeated = await buy(
    `orders/${order.number}/repeat`,
    { check: repeat.check, expectedCartRevision: repeat.expectedCartRevision },
    Cookie,
  );
  expect(repeated.status).toBe(200);
  image((await repeated.json<{ cart: { lines: Row[] }; lines: Row[] }>()).lines[0], "repeat result");
  image((await read<{ lines: Row[] }>("cart", buyer)).lines[0], "repeated cart");
  const edit = await buy(
    `orders/${order.number}/edit/quote`,
    { expectedVersion: 0, edits: [{ kind: "quantity", lineId: "sku-01", quantity: 2 }] },
    Cookie,
  );
  expect(edit.status, await edit.clone().text()).toBe(200);
  const changes = await edit.json<BuyerCompositionQuote>();
  image(changes.lines[0]?.after ?? undefined, "order edit");
  const packing = await read<SellerPackingList>("seller/orders/packing?store=lavka", headers);
  image(packing.windows.flatMap((w) => w.rows)[0], "packing");
  image(
    (await read<Page>("seller/catalog/products?store=lavka", headers)).items.find((r) => r.id === "product-01"),
    "seller catalog",
  );
  image((await read<Row[]>("seller/materials/products?store=lavka&ids=product-01", headers))[0], "material picker");
  image(
    (await read<{ products: Row[] }>("seller/broadcasts/products?store=lavka&id=product-01", headers)).products[0],
    "broadcast picker",
  );
  expect(await catalogSql("SELECT snapshot FROM orders WHERE number=?", order.number)).toEqual([
    { snapshot: original },
  ]);
  await catalogSql("UPDATE variants SET stock=0 WHERE id='sku-01'");
  image((await read<RepeatPreview>(`orders/${order.number}/repeat`, buyer)).lines[0], "unavailable repeat");
  expect((await read<RepeatPreview>(`orders/${order.number}/repeat`, buyer)).lines[0].quantity).toBe(0);
  await catalogSql("DELETE FROM product_photos WHERE product_id='product-01'");
  expect((await read<{ lines: Row[] }>("cart", buyer)).lines[0]).toHaveProperty("image", null);
  expect((await getAuth("/api/seller/catalog/products?store=test2", headers)).status).toBe(403);
  await catalogSql("UPDATE orders SET snapshot=json_remove(snapshot,'$.lines[0].image') WHERE number=?", order.number);
  const legacy = await catalogSql("SELECT snapshot FROM orders WHERE number=?", order.number);
  expect((await read<{ lines: Row[] }>(`orders/${order.number}`, buyer)).lines[0]).toHaveProperty("image", null);
  expect((await read<{ lines: Row[] }>(`seller/orders/${order.number}?store=lavka`, headers)).lines[0]).toHaveProperty(
    "image",
    null,
  );
  expect(await catalogSql("SELECT snapshot FROM orders WHERE number=?", order.number)).toEqual(legacy);
});
