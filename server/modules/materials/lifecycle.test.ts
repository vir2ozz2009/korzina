import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import type { Material } from "../../../src/shared/contracts/materials";
import { materialDraft } from "../../../src/shared/contracts/materials";
import { cookieFrom, getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, catalogStub, resetCatalog } from "../catalog/testing";
import { setupCheckout } from "../checkout/testing";
import { retireUnusedPhotos } from "../seller-catalog/photos";
import { type MaterialRow, materialOf, materialSelect } from "./read";

let seller: Awaited<ReturnType<typeof sellerFixture>>;
const path = (s: string) => `/api/seller/materials${s}?store=lavka`;
beforeAll(async () => {
  await setupPlatform();
  await setupCheckout();
  await resetCatalog();
  seller = await sellerFixture("korzina-demo-lavka");
  await catalogSql("DELETE FROM materials");
});
async function save(kind: string, input: unknown, id?: string) {
  const r = await postAuth(path(`/${kind}${id ? `/${id}` : ""}`), input, seller.headers);
  expect(r.status, await r.clone().text()).toBe(200);
  return r.json<Material>();
}
it("ДО-08: конец дня по серверному поясу, статус приоритетен, смена даты не публикует", async () => {
  const draft = materialDraft.parse({ title: "До конца дня", endDate: "2099-12-05" });
  const b = await save("banners", { ...draft, publish: true });
  expect(b.expiresAt).toBe(Date.parse("2099-12-05T17:00:00Z"));
  const statuses = await runInDurableObject(catalogStub(), (_instance, ctx) => {
    const row = ctx.storage.sql.exec<MaterialRow>(`${materialSelect} WHERE a.id=?`, b.id).one();
    return [
      materialOf(row, "korzina-demo-lavka", (b.expiresAt ?? 0) - 1).status,
      materialOf(row, "korzina-demo-lavka", b.expiresAt ?? 0).status,
    ];
  });
  expect(statuses).toEqual(["Показывается", "Срок показа закончился"]);
});
it("ДО-09/13/16: подтверждение удаления цели, право фото и последний потребитель", async () => {
  const photo = (
    await catalogSql(
      "SELECT media_id AS id FROM product_photos WHERE product_id='product-01' ORDER BY position LIMIT 1",
    )
  )[0].id as string;
  const b = await save("banners", {
    ...materialDraft.parse({ title: "Товар", photoId: photo, action: "product", targetId: "product-01" }),
    publish: true,
  });
  const product = await (await getAuth("/api/seller/catalog/products/product-01?store=lavka", seller.headers)).json<{
    revision: number;
  }>();
  const deletion = { products: [{ id: "product-01", revision: product.revision }], action: { kind: "delete" } };
  expect((await postAuth("/api/seller/catalog/bulk?store=lavka", deletion, seller.headers)).status).toBe(409);
  const links = await (await getAuth(path("/links/product-01"), seller.headers)).json<{ linksVersion: string }>();
  expect(
    (
      await postAuth(
        "/api/seller/catalog/bulk?store=lavka",
        { ...deletion, linksVersions: { "product-01": links.linksVersion } },
        seller.headers,
      )
    ).status,
  ).toBe(200);
  await runInDurableObject(catalogStub(), (_instance, ctx) => {
    retireUnusedPhotos(ctx.storage, [photo]);
  });
  expect((await catalogSql("SELECT expires_at FROM media WHERE id=?", photo))[0].expires_at).toBeNull();
  const status = await (await getAuth(path(`/banners/${b.id}`), seller.headers)).json<Material>();
  expect(status.status).toBe("Не показывается: товар или подборка удалены");
  await catalogSql("DELETE FROM product_photos WHERE media_id=?", photo);
  await catalogSql("UPDATE variants SET photo_id=NULL WHERE photo_id=?", photo);
  expect((await postAuth(path(`/banners/${b.id}/delete`), { expectedVersion: b.version }, seller.headers)).status).toBe(
    200,
  );
  expect((await catalogSql("SELECT expires_at FROM media WHERE id=?", photo))[0].expires_at).not.toBeNull();
});
it("ДО-13/17: закрытый набор фильтруется сервером; отозванное право закрывает и предпросмотр", async () => {
  const editor = await sellerFixture("korzina-demo-lavka", "employee", ["products"]);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE account_id=?")
    .bind(editor.accountId)
    .run();
  const draft = materialDraft.parse({ title: "Не опубликовано", products: ["product-05", "product-09"] });
  const query = { draft, input: { scope: "all", sort: "default" } };
  const r = await postAuth(path("/collections/preview-page"), query, editor.headers);
  expect(r.status, await r.clone().text()).toBe(200);
  expect((await r.json<{ items: { id: string }[] }>()).items.map((p) => p.id)).toEqual(["product-05", "product-09"]);
  await env.PLATFORM.prepare("UPDATE memberships SET permissions='[]' WHERE account_id=?").bind(editor.accountId).run();
  expect((await postAuth(path("/collections/preview-page"), query, editor.headers)).status).toBe(403);
  expect((await getAuth("/api/materials/collections/preview?shop=lavka")).status).toBe(404);
});
it("ДО-18: подборка использует обычные SKU, 2 × 45000, скрытие материала сохраняет корзину", async () => {
  await catalogSql("UPDATE variants SET price_minor=45000,stock=NULL,visible=1,sale_pause=NULL WHERE id='sku-05'");
  const c = await save("collections", {
    ...materialDraft.parse({ title: "С покупкой", products: ["product-05"] }),
    publish: true,
  });
  const auth = cookieFrom(await postAuth("/api/auth/guest?shop=lavka"));
  const guest = await postAuth(
    "/api/cart?shop=lavka",
    { variantId: "sku-05", quantity: 2, expectedRevision: 0 },
    { Cookie: auth },
  );
  expect(guest.status).toBe(200);
  const cookie = auth,
    cart = await guest.json<{ totalMinor: number; lines: { quantity: number }[] }>();
  expect(cart.totalMinor).toBe(90000);
  expect(cart.lines[0].quantity).toBe(2);
  expect(
    (await postAuth(path(`/collections/${c.id}/hide`), { expectedVersion: c.version }, seller.headers)).status,
  ).toBe(200);
  const current = await (await getAuth("/api/cart?shop=lavka", { Cookie: cookie })).json<{ totalMinor: number }>();
  expect(current.totalMinor).toBe(90000);
});
