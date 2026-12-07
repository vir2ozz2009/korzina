import { expect, it } from "vitest";
import type { CatalogOffer } from "../../../src/shared/contracts/catalog";
import { getAuth, postAuth } from "../../testing/auth";
import { catalogRequest, catalogSql } from "../catalog/testing";
import { json, seed, seller, setupReviews } from "./testing";

setupReviews();
it("О-17: every live source preserves rating, document and catalog/seller composition revisions do not change", async () => {
  const document = await json<{ catalogVersion: number }>(await catalogRequest("document"));
  const source = "/api/seller/catalog/products?store=lavka";
  const before = await json<{ revision: number; ratingRevision: string }>(await getAuth(source, seller.headers));
  for (let i = 0; i < 3; i++) await seed(`live:${i}`, i === 0 ? 3 : 5);
  const live = await json<{ items: CatalogOffer[]; catalogVersion: number }>(await catalogRequest("live?ids=sku-01"));
  expect(live.items[0].rating).toEqual({ enabled: true, count: 3, average: 4.3 });
  for (const path of [
    "page-offers?ids=sku-01",
    "page?scope=all",
    "page?scope=category:home",
    "page?scope=brand:brand-1",
    "search?q=" + encodeURIComponent("Томаты"),
  ]) {
    const body = await json<{ items: unknown[]; offers?: { items: CatalogOffer[] } }>(await catalogRequest(path));
    const offers = body.offers?.items ?? (body.items as CatalogOffer[]);
    expect(offers.find((r) => r.id === "sku-01")?.rating, path).toEqual(live.items[0].rating);
  }
  const favorites = await json<{ offers: CatalogOffer[] }>(
    await postAuth("/api/favorites/tiles?shop=lavka", { ids: ["product-01"] }),
  );
  expect(favorites.offers[0].rating).toEqual(live.items[0].rating);
  await catalogSql(
    "UPDATE products SET recommendations='manual',recommendation_ids=? WHERE id='product-05'",
    JSON.stringify(["product-01"]),
  );
  const recommendations = await json<{ recommendations: { offers: CatalogOffer[] } }>(
    await catalogRequest("products/product-05"),
  );
  expect(recommendations.recommendations.offers[0].rating).toEqual(live.items[0].rating);
  const current = await json<{ revision: number; ratingRevision: string; items: { id: string; rating: object }[] }>(
    await getAuth(`${source}&rev=${before.revision}&ratingRev=${before.ratingRevision}`, seller.headers),
  );
  expect(current.items.find((r) => r.id === "product-01")?.rating).toEqual(live.items[0].rating);
  // The manual recommendations edit changed catalog; capture again before a pure ratings operation.
  const stable = await json<typeof current>(await getAuth(source, seller.headers));
  const unchanged = await json<{ unchanged: boolean }>(
    await getAuth(`${source}&rev=${stable.revision}&ratingRev=${stable.ratingRevision}`, seller.headers),
  );
  expect(unchanged.unchanged).toBe(true);
  await seed("fourth", 5);
  const changed = await json<typeof current>(
    await getAuth(`${source}&rev=${stable.revision}&ratingRev=${stable.ratingRevision}`, seller.headers),
  );
  expect(changed.revision).toBe(stable.revision);
  expect(changed.items.find((r) => r.id === "product-01")?.rating).toMatchObject({ count: 4 });
  const doc = await json<{ items: object[] }>(await catalogRequest("document"));
  expect(JSON.stringify(doc.items)).not.toMatch(/rating|reviews/);
  expect(document.catalogVersion).toBe(live.catalogVersion);
});
it("О-05/17: disable returns unavailable without saved values everywhere; unavailable products do not reveal ratings", async () => {
  await seed("live", 5);
  await catalogSql("UPDATE review_state SET enabled=0 WHERE id=1");
  const live = await json<{ items: CatalogOffer[]; catalogVersion: number }>(await catalogRequest("live?ids=sku-01"));
  expect(live.items[0].rating).toEqual({ enabled: false });
  const rows = await json<{ items: { id: string; rating: object }[] }>(
    await getAuth("/api/seller/catalog/products?store=lavka", seller.headers),
  );
  expect(rows.items.find((r) => r.id === "product-01")?.rating).toEqual({ enabled: false });
  await catalogSql("UPDATE review_state SET enabled=1 WHERE id=1");
  await catalogSql("UPDATE variants SET stock=0 WHERE product_id='product-01'");
  await catalogSql("UPDATE catalog_state SET hide_out_of_stock=1 WHERE id=1");
  const hidden = await json<{ items: CatalogOffer[]; catalogVersion: number }>(await catalogRequest("live?ids=sku-01"));
  expect(hidden.items[0].rating).toBeUndefined();
});
