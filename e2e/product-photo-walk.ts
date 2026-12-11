import type { CatalogTile } from "../src/shared/contracts/catalog";
import type { Material, MaterialPage } from "../src/shared/contracts/materials";
import { hidePhotoCollection, preparePhotoCollection } from "./product-photo-fixture";
import { loadedPhotos } from "./product-photos";
import { placePickup } from "./seller-orders";
import { expect, test } from "./test";

// Remote runs use explicitly prepared training data; never reset a shared shop.
const shop = process.env.PHOTO_SHOP ?? "test2";
const suffix = `shop=${shop}`;
export function registerProductPhotoWalk() {
  test("@home-cart BUG-035: покупатель и продавец — исходные фото без заглушек и ошибок загрузки", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(150_000);
    const remote = !baseURL?.startsWith("http://127.0.0.1");
    test.skip(remote && !process.env.PHOTO_SHOP, "CI выполняет обход локально; Demo требует явных учебных сессий");
    if (remote) expect(new URL(baseURL ?? "").hostname).toBe("demo.korzina.app");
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
      ...(!remote ? { extraHTTPHeaders: { "CF-Connecting-IP": `photos-buyer-${crypto.randomUUID()}` } } : {}),
      ...(remote ? { storageState: process.env.PHOTO_BUYER_STATE } : {}),
    });
    const seller = await browser.newContext({
      baseURL,
      viewport: { width: 390, height: 844 },
      ...(!remote ? { extraHTTPHeaders: { "CF-Connecting-IP": `photos-seller-${crypto.randomUUID()}` } } : {}),
    });
    if (!remote)
      for (const client of [buyer, seller])
        await client.route(/^https?:\/\/(?!127\.0\.0\.1(?::|\/))/, async (route) => {
          const headers = await route.request().allHeaders();
          delete headers["cf-connecting-ip"];
          await route.continue({ headers });
        });
    let prepared = false;
    let generatedOrder: number | undefined;
    let fixtureCollection: Material | null = null;
    try {
      if (remote)
        await seller.addCookies([
          { name: "korzina_seller", value: process.env.PHOTO_SELLER_SESSION ?? "", url: baseURL ?? "" },
        ]);
      else expect((await seller.request.post("/__e2e/test2/seller")).status()).toBe(204);
      let orderNumber: number;
      let packingDate: string | undefined;
      if (remote) orderNumber = Number(process.env.PHOTO_ORDER_NUMBER);
      else {
        const order = await placePickup(buyer.request, false);
        orderNumber = order.number;
        packingDate = order.time?.date;
      }
      if (!remote) generatedOrder = orderNumber;
      const initialCart = await (await buyer.request.get(`/api/cart?${suffix}`)).json();
      expect(initialCart.lines, "Обход использует отдельную пустую учебную корзину").toHaveLength(0);
      prepared = true;
      const doc = await buyer.request.get(`/api/catalog/page?${suffix}&scope=all`);
      expect(doc.ok()).toBe(true);
      const catalog = (await doc.json()) as { items: CatalogTile[] };
      const products = catalog.items.filter((p) => p.image);
      expect(products.length, "Нужны товары с фото").toBeGreaterThan(0);
      const names = new Set(products.map((p) => p.name));
      const product = products[0];
      if (!remote) fixtureCollection = await preparePhotoCollection(buyer.request, seller.request, shop, product.id);
      const selected = await buyer.request.post(`/api/favorites/merge?${suffix}`, {
        data: { ids: [product.id] },
        headers: { "Idempotency-Key": crypto.randomUUID() },
      });
      expect(selected.ok()).toBe(true);
      const page = await buyer.newPage();
      await page.goto(`/?${suffix}`);
      await expect(page.getByRole("main").first()).toBeVisible();
      const context = JSON.parse((await page.locator("#shop-context").textContent()) ?? "{}") as { id: string };
      await buyer.addInitScript((id) => localStorage.setItem(`korzina:${id}:buyer`, "1"), context.id);
      let checked = 0;
      const routes = [
        "/",
        "/catalog",
        `/search?q=${encodeURIComponent(product.name)}`,
        `/p/${product.id}`,
        "/favorites",
        "/cart",
        `/orders/${orderNumber}`,
        "/bundles",
      ];
      const counts: number[] = [];
      const parallel = remote ? 1 : 2;
      for (let offset = 0; offset < routes.length; offset += parallel)
        counts.push(
          ...(await Promise.all(
            routes.slice(offset, offset + parallel).map((route) =>
              test.step(`Покупатель: ${route}`, async () => {
                const browse = await buyer.newPage();
                try {
                  await browse.goto(`${route}${route.includes("?") ? "&" : "?"}${suffix}`);
                  await expect(browse.getByRole("main").first(), route).toBeVisible();
                  if (!["/cart", "/bundles"].includes(route) && !route.startsWith("/p/"))
                    await expect(browse.locator("[data-product-name]").first()).toBeVisible();
                  const count = await loadedPhotos(browse, names);
                  if (route === "/") {
                    const circles = browse.locator(".is-brand .r2-section-photo");
                    for (const circle of await circles.all()) {
                      await circle.scrollIntoViewIfNeeded();
                      const shape = await circle.evaluate((el) => ({
                        w: el.clientWidth,
                        h: el.clientHeight,
                        radius: Number.parseFloat(getComputedStyle(el).borderRadius),
                      }));
                      expect(Math.abs(shape.w - shape.h), "IMP-076: круглый бренд").toBeLessThanOrEqual(1);
                      expect(shape.radius).toBeGreaterThanOrEqual(shape.w / 2);
                      for (const logo of await circle.locator("img").all())
                        expect(await logo.evaluate((el) => getComputedStyle(el).objectFit)).toBe("contain");
                    }
                  }
                  return count;
                } finally {
                  await browse.close();
                }
              }),
            ),
          )),
        );
      checked += counts.reduce((sum, value) => sum + value, 0);
      await test.step("D-R2-L01: пустой поиск с условием", async () => {
        await page.goto(`/search?q=несуществует&inStock=1&${suffix}`);
        await expect(page.getByText("По этим фильтрам ничего не найдено", { exact: true })).toBeVisible();
        await expect(page.getByRole("group", { name: "Управление списком" })).toHaveCount(0);
        await expect(page.getByText("0 товаров", { exact: true })).toHaveCount(0);
        await page.getByRole("button", { name: "Сбросить фильтры", exact: true }).click();
        await expect(page).toHaveURL(
          (url) => !url.searchParams.has("inStock") && url.searchParams.get("q") === "несуществует",
        );
      });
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
      await expect(repeat).toHaveCount(0);
      await expect(page.locator("[data-product-name]").first()).toBeVisible();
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
      const sellerRoutes = [
        "/seller/products",
        `/seller/orders/${orderNumber}`,
        `/seller/workday/packing${packingDate ? `?day=${packingDate}` : ""}`,
        "/seller/showcase/categories",
        "/seller/promotions",
      ];
      const sellerCounts: number[] = [];
      for (let offset = 0; offset < sellerRoutes.length; offset += parallel)
        sellerCounts.push(
          ...(await Promise.all(
            sellerRoutes.slice(offset, offset + parallel).map((route) =>
              test.step(`Продавец: ${route}`, async () => {
                const cabinet = await seller.newPage();
                try {
                  await cabinet.goto(`${route}${route.includes("?") ? "&" : "?"}${suffix}&store=${shop}`);
                  await expect(cabinet.getByRole("main").first(), route).toBeVisible();
                  await expect(
                    cabinet.locator("[data-product-photo]").first(),
                    `${route}: данные с фото загружены`,
                  ).toBeVisible();
                  return await loadedPhotos(cabinet, names);
                } finally {
                  await cabinet.close();
                }
              }),
            ),
          )),
        );
      checked += sellerCounts.reduce((sum, value) => sum + value, 0);
      expect(checked, "Обход действительно проверил фото").toBeGreaterThan(10);
    } finally {
      // Only this fixture buyer's temporary cart is cleared; educational orders remain.
      if (prepared) {
        if (fixtureCollection) await hidePhotoCollection(seller.request, shop, fixtureCollection);
        if (generatedOrder !== undefined) {
          const order = await (await buyer.request.get(`/api/orders/${generatedOrder}?${suffix}`)).json();
          const cancelled = await buyer.request.post(`/api/orders/${generatedOrder}/cancel?${suffix}`, {
            data: { expectedVersion: order.version },
            headers: { "Idempotency-Key": crypto.randomUUID() },
          });
          expect(cancelled.ok(), "Учебный заказ сохранён отменённым, запас возвращён").toBe(true);
        }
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
