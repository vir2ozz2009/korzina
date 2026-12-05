import { env } from "cloudflare:workers";
import { beforeAll, beforeEach, expect, it } from "vitest";
import type { Material, MaterialDraft } from "../../../src/shared/contracts/materials";
import { materialDraft } from "../../../src/shared/contracts/materials";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, resetCatalog } from "../catalog/testing";
import { setupCheckout } from "../checkout/testing";

const shop = "korzina-demo-lavka";
const path = (s: string, store = "lavka") => `/api/seller/materials${s}${s.includes("?") ? "&" : "?"}store=${store}`;
let owner: Awaited<ReturnType<typeof sellerFixture>>;
const draft = (overrides: Partial<MaterialDraft> = {}) => materialDraft.parse({ title: "К завтраку", ...overrides });
async function save(kind: "collections" | "banners", input: unknown, id?: string, headers = owner.headers) {
  return postAuth(path(`/${kind}${id ? `/${id}` : ""}`), input, headers);
}
async function saved(kind: "collections" | "banners", input: unknown, id?: string) {
  const res = await save(kind, input, id);
  expect(res.status, await res.clone().text()).toBe(200);
  return res.json<Material>();
}
async function home() {
  const r = await getAuth("/api/materials/home?shop=lavka");
  expect(r.status).toBe(200);
  return r.json<{ banners: Material[]; collections: Material[] }>();
}
beforeAll(async () => {
  await setupPlatform();
  await setupCheckout();
  owner = await sellerFixture(shop);
});
beforeEach(async () => {
  await resetCatalog();
  await catalogSql("DELETE FROM materials");
  await catalogSql("UPDATE products SET sale_pause=NULL");
  await catalogSql("UPDATE variants SET sale_pause=NULL");
});

it("ДО-01/07/11: покупаемость, автофото, ручное скрытие и пустые ленты", async () => {
  expect(await home()).toMatchObject({ banners: [], collections: [], next: null });
  const c = await saved("collections", {
    ...draft({ products: ["product-01", "product-05", "product-09"] }),
    publish: true,
  });
  const b = await saved("banners", { ...draft({ action: "collection", targetId: c.id }), publish: true });
  expect((await home()).collections[0].id).toBe(c.id);
  await catalogSql("UPDATE products SET sale_pause=0 WHERE id IN ('product-01','product-05','product-09')");
  expect((await home()).collections).toHaveLength(0);
  expect((await home()).banners).toHaveLength(0);
  await catalogSql("UPDATE products SET sale_pause=NULL WHERE id='product-05'");
  expect((await home()).banners[0].id).toBe(b.id);
  expect((await postAuth(path(`/banners/${b.id}/hide`), { expectedVersion: b.version }, owner.headers)).status).toBe(
    200,
  );
  expect((await home()).banners).toHaveLength(0);
});
it("ДО-06: пять мест включают временно недоступные; параллельная публикация атомарна", async () => {
  const inputs = Array.from({ length: 6 }, (_, i) => ({
    ...draft({ title: `Баннер ${i}`, action: i === 0 ? "product" : "none", targetId: i === 0 ? "product-01" : null }),
    publish: true,
  }));
  await catalogSql("UPDATE products SET sale_pause=0 WHERE id='product-01'");
  const responses = await Promise.all(inputs.map((input) => save("banners", input)));
  expect(responses.filter((r) => r.ok)).toHaveLength(5);
  expect(responses.filter((r) => r.status === 400)).toHaveLength(1);
  expect((await home()).banners.length).toBeLessThanOrEqual(5);
});
it("ДО-12/13: неизменный повтор, конфликт версии, магазин и отзыв доступа до повторного результата", async () => {
  const headers = { ...owner.headers, "Idempotency-Key": crypto.randomUUID() },
    input = { ...draft(), publish: false };
  const a = await save("banners", input, undefined, headers),
    b = await save("banners", input, undefined, headers);
  const material = await a.json<Material>();
  expect(await b.json()).toEqual(material);
  expect((await save("banners", { ...input, title: "Другое" }, undefined, headers)).status).toBe(409);
  expect((await save("banners", { ...input, expectedVersion: material.version }, material.id)).status).toBe(200);
  expect((await save("banners", { ...input, expectedVersion: material.version }, material.id)).status).toBe(409);
  expect((await getAuth(path(`/banners/${material.id}`, "test2"), owner.headers)).status).toBe(403);
  expect((await getAuth(path("/banners"))).status).toBe(401);
  const employee = await sellerFixture(shop, "employee", []);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE account_id=?")
    .bind(employee.accountId)
    .run();
  expect((await getAuth(path("/banners"), employee.headers)).status).toBe(403);
  const editor = await sellerFixture(shop, "employee", ["products"]);
  expect((await getAuth(path("/banners"), editor.headers)).status).toBe(200);
  const temporary = await sellerFixture(shop),
    h = { ...temporary.headers, "Idempotency-Key": crypto.randomUUID() };
  expect((await save("banners", input, undefined, h)).status).toBe(200);
  await env.PLATFORM.prepare("UPDATE memberships SET revoked_at=? WHERE shop_id=? AND account_id=?")
    .bind(Date.now(), shop, temporary.accountId)
    .run();
  expect((await save("banners", input, undefined, h)).status).toBe(403);
});
it("ДО-04/08: валидация связей, длины и дата магазина без автоматической перепубликации", async () => {
  expect((await save("banners", { ...draft({ action: "product" }), publish: true })).status).toBe(400);
  expect((await save("banners", { ...draft({ action: "product" }), publish: false })).status).toBe(200);
  expect((await save("banners", { ...draft(), title: "ы".repeat(31) })).status).toBe(400);
  expect((await save("banners", { ...draft(), text: "а".repeat(61) })).status).toBe(400);
  expect((await save("banners", { ...draft({ bannerView: "image", title: "" }), publish: true })).status).toBe(400);
  const b = await saved("banners", { ...draft(), publish: true });
  await catalogSql("UPDATE materials SET expires_at=? WHERE id=?", Date.now() - 1, b.id);
  expect((await home()).banners).toHaveLength(0);
  const next = await saved("banners", { ...draft({ endDate: "2099-12-05" }), expectedVersion: b.version }, b.id);
  expect(next.status).toBe("Срок показа закончился");
  expect((await home()).banners).toHaveLength(0);
  const published = await saved(
    "banners",
    { ...draft({ endDate: "2099-12-05" }), expectedVersion: next.version, publish: true },
    b.id,
  );
  expect(published.status).toBe("Показывается");
});
it("ДО-09/10: связи подтверждаются по свежей версии; порядок не теряет незагруженные строки", async () => {
  const c = await saved("collections", { ...draft({ products: ["product-01"] }), publish: true });
  await saved("banners", { ...draft({ action: "collection", targetId: c.id }), publish: true });
  expect(
    (await postAuth(path(`/collections/${c.id}/hide`), { expectedVersion: c.version }, owner.headers)).status,
  ).toBe(409);
  const links = await (await getAuth(path(`/links/${c.id}`), owner.headers)).json<{ linksVersion: string }>();
  await saved("banners", { ...draft({ action: "collection", targetId: c.id }), publish: false });
  expect(
    (await postAuth(path(`/collections/${c.id}/hide`), { expectedVersion: c.version, ...links }, owner.headers)).status,
  ).toBe(409);
  for (let i = 0; i < 52; i++) await saved("collections", draft({ title: `Подборка ${i}` }));
  const first = await (await getAuth(path("/collections"), owner.headers)).json<{
    items: Material[];
    orderVersion: number;
    next: string;
  }>();
  expect(first.items).toHaveLength(50);
  expect(first.next).toBeTruthy();
  expect(
    (
      await postAuth(
        path("/collections/order"),
        { id: first.items[0].id, beforeId: first.items[2].id, expectedVersion: first.orderVersion },
        owner.headers,
      )
    ).status,
  ).toBe(200);
  expect((await catalogSql("SELECT count(*) AS n FROM materials WHERE kind='collections'"))[0].n).toBe(53);
  expect((await getAuth(path(`/collections?cursor=${encodeURIComponent(first.next)}`), owner.headers)).status).toBe(
    409,
  );
});
it("ДО-14/15/18: серверная область, порядок, фильтры и обычная цена", async () => {
  const c = await saved("collections", {
    ...draft({ products: ["product-09", "product-01", "product-05"] }),
    publish: true,
  });
  const route = `/api/catalog/page?shop=lavka&scope=collection:${c.id}&count=1`;
  const read = await getAuth(route);
  expect(read.status, await read.clone().text()).toBe(200);
  const page = await read.json<{
    items: { id: string }[];
    count: number;
    offers: { items: { priceMinor: number }[] };
  }>();
  expect(page.items.map((p) => p.id)).toEqual(["product-09", "product-01", "product-05"]);
  expect(page.count).toBe(3);
  const zero = await getAuth(`${route}&min=900000000`);
  expect((await zero.json<{ count: number }>()).count).toBe(0);
  expect((await home()).collections).toHaveLength(1);
  expect((await getAuth(`/api/materials/collections/${c.id}?shop=test2`)).status).toBe(404);
  expect(
    (await postAuth(path(`/collections/${c.id}/hide`), { expectedVersion: c.version }, owner.headers)).status,
  ).toBe(200);
  expect((await getAuth(route)).status).toBe(404);
});
it("ДО-05/16/17: предпросмотр не записывает, файлы удерживаются материалом; удалённый товар не воскресает", async () => {
  const b = await saved("banners", draft({ photoId: "demo-milk" }));
  const countBefore = (await catalogSql("SELECT count(*) AS n FROM materials"))[0].n;
  const preview = await postAuth(
    path("/collections/preview"),
    { draft: draft({ products: ["product-01"] }) },
    owner.headers,
  );
  expect(preview.status, await preview.clone().text()).toBe(200);
  expect((await catalogSql("SELECT count(*) AS n FROM materials"))[0].n).toBe(countBefore);
  const c = await saved("collections", draft({ products: ["product-01"] }));
  await catalogSql("DELETE FROM products WHERE id='product-01'");
  const stale = await save("collections", { ...draft({ products: ["product-01"] }), expectedVersion: c.version }, c.id);
  expect(stale.status).toBe(409);
  expect((await getAuth(path(`/banners/${b.id}`), owner.headers)).status).toBe(200);
});

it("ДО-11/18: документ каталога включает индексированный признак материалов, в том числе без товаров", async () => {
  const document = async () =>
    (await getAuth("/api/catalog/document?shop=lavka&limit=16")).json<{ hasMaterials: boolean }>();
  expect((await document()).hasMaterials).toBe(false);
  await catalogSql("UPDATE variants SET visible=0");
  const banner = await saved("banners", { ...draft({ title: "Информация магазина" }), publish: true });
  expect((await document()).hasMaterials).toBe(true);
  expect((await home()).banners.map((m) => m.id)).toEqual([banner.id]);
  expect(
    (await postAuth(path(`/banners/${banner.id}/hide`), { expectedVersion: banner.version }, owner.headers)).status,
  ).toBe(200);
  expect((await document()).hasMaterials).toBe(false);
});
