import { runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { catalogProductContract } from "../../../src/shared/contracts/catalog";
import type { PromoOffer, PromoTerms } from "../../../src/shared/contracts/promo";
import {
  bundlePageContract,
  offerSignalsContract,
  salePageContract,
} from "../../../src/shared/contracts/storefront-offers";
import { sellerFixture } from "../../testing/auth";
import { buy, customer } from "../checkout/testing";
import { readCart, seller, shop } from "../promo/cart-followup-fixture";
import { saleSelection } from "./sale";
import { readProduct } from "./service";
import { catalogSql, catalogStub } from "./testing";

const get = (path: string) =>
  exports.default.fetch(
    new Request(`https://demo.korzina.app/api/catalog/${path}${path.includes("?") ? "&" : "?"}shop=lavka`),
  );
const base: PromoTerms = {
  name: "Завтрак",
  kind: "automatic",
  confirmed: false,
  discount: { type: "fixed", value: 0 },
  scope: { type: "all" },
};
async function publish(terms: PromoTerms) {
  const { headers } = await sellerFixture(shop);
  const response = await seller(headers, { action: "publish", revision: 0, terms });
  expect(response.status).toBe(200);
  return response.json<PromoOffer>();
}
const combo = (extra: Partial<PromoTerms> = {}): PromoTerms => ({
  ...base,
  group: {
    type: "bundle",
    priceMinor: 22000,
    limit: 2,
    components: [
      { variantId: "sku-01", quantity: 1 },
      { variantId: "sku-02", quantity: 1 },
    ],
  },
  ...extra,
});

it("А-28–31: полный отбор, скидочная фасовка и ценовой диапазон одной пары; срок меняет маркер без catalogVersion", async () => {
  await catalogSql("UPDATE variants SET old_price_minor=NULL,promo_starts_at=NULL,promo_ends_at=NULL");
  await catalogSql("UPDATE variants SET price_minor=8000,old_price_minor=10000,visible=1,stock=10 WHERE id='sku-01'");
  await catalogSql("UPDATE variants SET price_minor=5000,visible=1,stock=10 WHERE id='sku-02'");
  const signals = offerSignalsContract.parse(await (await get("offer-signals")).json());
  expect(signals.sale).toBe(true);
  const page = salePageContract.parse(await (await get("sales?min=7000&max=9000")).json());
  expect(page.items.map((p) => p.id)).toEqual(["product-01"]);
  expect(page.preferred).toEqual({ "product-01": "sku-01" });
  expect(page.offers.items.find((o) => o.id === "sku-01")).toMatchObject({ priceMinor: 8000, oldPriceMinor: 10000 });
  expect(salePageContract.parse(await (await get("sales?max=6000")).json()).count).toBe(0);
  // Both discounted SKUs match public eligibility, only B matches this range.
  await catalogSql("UPDATE variants SET old_price_minor=5500 WHERE id='sku-02'");
  expect(salePageContract.parse(await (await get("sales?max=6000")).json()).preferred).toEqual({
    "product-01": "sku-02",
  });
  await catalogSql("UPDATE variants SET old_price_minor=NULL WHERE id='sku-02'");
  const now = Date.now();
  await catalogSql("UPDATE variants SET promo_ends_at=? WHERE id='sku-01'", now + 60000);
  await runInDurableObject(catalogStub(), (_instance, ctx) => {
    const before = saleSelection(ctx.storage, { scope: "all" }, true, now);
    const after = saleSelection(ctx.storage, { scope: "all" }, true, now + 60001);
    expect(before.count).toBe(1);
    expect(after.count).toBe(0);
    expect(after.version).not.toBe(before.version);
  });
});

it("А-30/31: проценты 25/20/10 и стабильное продолжение, устаревшие условия отвергают next", async () => {
  await catalogSql("UPDATE variants SET old_price_minor=NULL,promo_starts_at=NULL,promo_ends_at=NULL");
  for (let i = 0; i < 18; i++) {
    await catalogSql(
      "INSERT INTO products(id,name,category_id,published,visible) VALUES(?,?,'empty',1,1)",
      `sale-${String(i).padStart(2, "0")}`,
      `Скидочный ${i}`,
    );
    await catalogSql(
      "INSERT INTO variants(id,product_id,name,price_minor,old_price_minor,stock,visible) VALUES(?,?,'1 шт.',?,10000,10,1)",
      `sale-v-${i}`,
      `sale-${String(i).padStart(2, "0")}`,
      i === 0 ? 7500 : i === 1 ? 8000 : 9000,
    );
  }
  const first = salePageContract.parse(await (await get("sales")).json());
  expect(first.count).toBe(18);
  expect(first.items).toHaveLength(16);
  expect(first.items.slice(0, 3).map((p) => p.id)).toEqual(["sale-00", "sale-01", "sale-02"]);
  const second = salePageContract.parse(
    await (await get(`sales?cursor=${encodeURIComponent(first.next ?? "")}`)).json(),
  );
  expect(second.items).toHaveLength(2);
  expect(new Set([...first.items, ...second.items].map((i) => i.id)).size).toBe(18);
  await catalogSql("UPDATE variants SET stock=0 WHERE id='sale-v-0'");
  expect((await get(`sales?cursor=${encodeURIComponent(first.next ?? "")}`)).status).toBe(409);
});

it("А-32–36: только автоматические доступные наборы, реальные X/Y и лимит; чтение не расходует акции, addItems атомарен", async () => {
  await catalogSql(
    "UPDATE variants SET visible=1,stock=10,old_price_minor=NULL,price_minor=CASE id WHEN 'sku-01' THEN 15000 ELSE 10000 END WHERE id IN ('sku-01','sku-02')",
  );
  const automatic = await publish(combo());
  await publish(combo({ kind: "code", code: "SECRET", publicInCart: true, name: "По коду" }));
  const first = bundlePageContract.parse(await (await get("bundles")).json());
  expect(first.items).toHaveLength(1);
  const product = catalogProductContract.parse(await (await get("products/product-01")).json());
  const bundles = product.variants.flatMap((v) => v.groupPromos ?? []).filter((p) => p.type === "bundle");
  expect(bundles.length).toBeGreaterThan(0);
  expect(
    bundles.every((b) => b.id === automatic.id && !b.code && b.priceMinor === 22000 && b.comparisonMinor === 25000),
  ).toBe(true);
  await runInDurableObject(catalogStub(), (_instance, ctx) => {
    let count = 0;
    const storage = new Proxy(ctx.storage, {
      get(target, key) {
        if (key !== "sql") return Reflect.get(target, key, target);
        return new Proxy(target.sql, {
          get(sql, method) {
            if (method !== "exec") return Reflect.get(sql, method, sql);
            return (query: string, ...bindings: SqlStorageValue[]) => {
              count++;
              return sql.exec(query, ...bindings);
            };
          },
        });
      },
    });
    readProduct(storage, "product-01", "korzina-demo-lavka", "", true);
    expect(count).toBeLessThanOrEqual(3);
  });
  expect(first.items[0]).toMatchObject({ id: automatic.id, priceMinor: 22000, comparisonMinor: 25000, limit: 2 });
  expect(first.items[0].components).toHaveLength(2);
  expect(first.items[0].components[0]).toHaveProperty("image");
  expect((await catalogSql("SELECT count(*) AS n FROM promo_uses"))[0].n).toBe(0);
  const Cookie = await customer("sku-01");
  const before = await readCart(Cookie);
  const body = {
    expectedRevision: before.revision,
    addItems: first.items[0].components.map(({ variantId, quantity }) => ({ variantId, quantity })),
  };
  const key = crypto.randomUUID();
  const response = await buy("cart", body, Cookie, key);
  expect(response.status).toBe(200);
  const cart = await response.json();
  expect(await (await buy("cart", body, Cookie, key)).json()).toEqual(cart);
  const after = await readCart(Cookie);
  expect(after.lines.map((l) => [l.variantId, l.quantity])).toEqual([
    ["sku-01", 2],
    ["sku-02", 1],
  ]);
  await catalogSql("UPDATE variants SET stock=1 WHERE id='sku-01'");
  const current = await readCart(Cookie);
  expect((await buy("cart", { ...body, expectedRevision: current.revision }, Cookie)).status).toBe(409);
  expect((await readCart(Cookie)).lines).toEqual(current.lines);
  await catalogSql("UPDATE variants SET stock=0 WHERE id='sku-02'");
  expect(bundlePageContract.parse(await (await get("bundles")).json()).items).toEqual([]);
});

it("А-34: конкурирующая автоматика исключает фиктивную экономию; нехватка компонента скрывает состав", async () => {
  await catalogSql(
    "UPDATE variants SET visible=1,stock=10,old_price_minor=NULL,price_minor=CASE id WHEN 'sku-01' THEN 15000 ELSE 10000 END WHERE id IN ('sku-01','sku-02')",
  );
  const automatic = await publish(combo());
  await publish({ ...base, name: "Выгоднее", discount: { type: "percent", value: 2000 } });
  const projected = catalogProductContract.parse(await (await get("products/product-01")).json());
  expect(projected.variants[0].groupPromos?.find((p) => p.id === automatic.id)).toMatchObject({
    priceMinor: 20000,
    comparisonMinor: 20000,
    betterAutomatic: true,
  });
  const page = bundlePageContract.parse(await (await get("bundles")).json());
  expect(page.items.find((i) => i.id === automatic.id)).toMatchObject({
    priceMinor: 20000,
    comparisonMinor: 20000,
    betterAutomatic: true,
  });
});
