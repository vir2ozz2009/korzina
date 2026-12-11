import type { CatalogTile } from "../src/shared/contracts/catalog";
import type { MaterialPage } from "../src/shared/contracts/materials";
import { loadedPhotos } from "./product-photos";
import { placePickup } from "./seller-orders";
import { expect, test } from "./test";

// Remote runs use explicitly prepared training data; never reset a shared shop.
const shop = process.env.PHOTO_SHOP ?? "test2";
const suffix = `shop=${shop}`;
export function registerProductPhotoWalk() {
  test("BUG-035: покупатель и продавец — исходные фото без заглушек и ошибок загрузки", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(150_000);
    const remote = !baseURL?.startsWith("http://127.0.0.1");
    if (
      remote &&
      (!process.env.PHOTO_BUYER_STATE || !process.env.PHOTO_SELLER_SESSION || !process.env.PHOTO_ORDER_NUMBER)
    )
      throw new Error(
        "Подготовьте учебного покупателя, номер его заказа и временную сессию продавца; PHOTO_BUYER_STATE / PHOTO_ORDER_NUMBER / PHOTO_SELLER_SESSION",
      );
    const buyer = await browser.newContext({
      baseURL,
      viewport: { width: 390, height: 844 },
      ...(remote ? { storageState: process.env.PHOTO_BUYER_STATE } : {}),
    });
    const seller = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    let prepared = false;
    try {
      if (remote)
        await seller.addCookies([
          { name: "korzina_seller", value: process.env.PHOTO_SELLER_SESSION ?? "", url: baseURL ?? "" },
        ]);
      else expect((await seller.request.post("/__e2e/test2/seller")).status()).toBe(204);
      const orderNumber = remote
        ? Number(process.env.PHOTO_ORDER_NUMBER)
        : (await placePickup(buyer.request, false)).number;
      prepared = true;
      const doc = await buyer.request.get(`/api/catalog/page?${suffix}&scope=all`);
      expect(doc.ok()).toBe(true);
      const catalog = (await doc.json()) as { items: CatalogTile[] };
      const products = catalog.items.filter((p) => p.image);
      expect(products.length, "Нужны товары с фото").toBeGreaterThan(0);
      const names = new Set(products.map((p) => p.name));
      const product = products[0];
      if (!remote) {
        const existing = (await (
          await buyer.request.get(`/api/materials/collections?${suffix}`)
        ).json()) as MaterialPage;
        if (!existing.items.some((item) => item.photo)) {
          const created = await seller.request.post(`/api/seller/materials/collections?${suffix}&store=${shop}`, {
            data: { title: "Учебное фото BUG-035", products: [product.id], publish: true },
            headers: { "Idempotency-Key": crypto.randomUUID() },
          });
          expect(created.ok(), await created.text()).toBe(true);
        }
      }
      const selected = await buyer.request.post(`/api/favorites/merge?${suffix}`, {
        data: { ids: [product.id] },
        headers: { "Idempotency-Key": crypto.randomUUID() },
      });
      expect(selected.ok()).toBe(true);
      const page = await buyer.newPage();
      let checked = 0;
      for (const route of [
        "/",
        "/catalog",
        `/search?q=${encodeURIComponent(product.name)}`,
        `/p/${product.id}`,
        "/favorites",
        "/cart",
        `/orders/${orderNumber}`,
        "/bundles",
      ]) {
        await test.step(`Покупатель: ${route}`, async () => {
          await page.goto(`${route}${route.includes("?") ? "&" : "?"}${suffix}`);
          await expect(page.getByRole("main").first()).toBeVisible();
          if (!["/cart", "/bundles"].includes(route) && !route.startsWith("/p/"))
            await expect(page.locator("[data-product-name]").first()).toBeVisible();
          checked += await loadedPhotos(page, names);
        });
      }
      await page.goto(`/orders/${orderNumber}?${suffix}`);
      await page.getByRole("button", { name: "Повторить заказ", exact: true }).click();
      const repeat = page.getByRole("dialog", { name: "Повторить заказ" });
      await expect(
        repeat.getByRole("button", { name: /Добавить в корзину|Принять изменения и добавить/ }),
      ).toBeVisible();
      await expect(repeat.locator("[data-product-photo] img").first(), "BUG-007: фото строки повтора").toBeVisible();
      checked += await loadedPhotos(page, names);
      await repeat.getByRole("button", { name: /Добавить в корзину|Принять изменения и добавить/ }).click();
      await expect(page).toHaveURL(/\/cart\?/);
      checked += await loadedPhotos(page, names);
      await page.goto(`/collections?${suffix}`);
      const materials = await buyer.request.get(`/api/materials/collections?${suffix}`);
      expect(materials.ok()).toBe(true);
      const collections = ((await materials.json()) as MaterialPage).items.filter((m) => m.photo);
      expect(collections.length, "Нужна подборка с фото").toBeGreaterThan(0);
      for (const item of collections) {
        const tile = page.getByRole("link", { name: item.title, exact: true });
        await tile.scrollIntoViewIfNeeded();
        const photo = tile.locator(".collection34 img");
        await expect(photo, `BUG-034: ${item.title}`).toBeVisible();
        await expect.poll(() => photo.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
        checked++;
      }
      const cabinet = await seller.newPage();
      for (const route of [
        "/seller/products",
        `/seller/orders/${orderNumber}`,
        "/seller/workday/packing",
        "/seller/showcase/categories",
        "/seller/promotions",
      ]) {
        await test.step(`Продавец: ${route}`, async () => {
          await cabinet.goto(`${route}?${suffix}&store=${shop}`);
          await expect(cabinet.getByRole("main").first()).toBeVisible();
          checked += await loadedPhotos(cabinet, names);
        });
      }
      expect(checked, "Обход действительно проверил фото").toBeGreaterThan(10);
    } finally {
      // Only this fixture buyer's temporary cart is cleared; educational orders remain.
      if (prepared) {
        const cart = (await (await buyer.request.get(`/api/cart?${suffix}`)).json()) as {
          revision: number;
          lines: { variantId: string }[];
        };
        for (const line of cart.lines) {
          const result = await buyer.request.post(`/api/cart?${suffix}`, {
            data: { variantId: line.variantId, quantity: 0, expectedRevision: cart.revision },
            headers: { "Idempotency-Key": crypto.randomUUID() },
          });
          expect(result.ok()).toBe(true);
          cart.revision = (await result.json()).revision;
        }
      }
      await buyer.close();
      await seller.close();
    }
  });
}
