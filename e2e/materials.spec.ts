import { fileURLToPath } from "node:url";
import { expect, test } from "./test";

test.use({ screenshot: "off" });

test("14.2: край фото сбоку — круассан, вертикальное фото и молоко", async ({ page }) => {
  test.setTimeout(60_000);
  const photos = [
    { id: "e3816e44-e36b-4382-b070-ce1111564289", title: "Круассан", width: 800, height: 800 },
    { id: "a9b44c7f-3948-41ca-b294-84e5a9f0e717", title: "Вертикальное фото", width: 800, height: 1200 },
    { id: "fd472251-8d6b-4437-93d5-12658958e696", title: "Молоко", width: 800, height: 800 },
  ];
  const banners = photos.map(({ id, title, width, height }) => ({
    id,
    title,
    text: "Для вашего утра",
    kind: "banners",
    bannerView: "side",
    photoOrigin: "product",
    crop: { x: 0.5, y: 0.5, scale: 1 },
    action: "none",
    expired: false,
    expiresAt: null,
    photo: {
      width,
      height,
      src: `/seed/banner-side/${id}.webp`,
      srcSet: "",
      original: { src: `/seed/banner-side/${id}.webp` },
    },
  }));
  // Exact training-shop photos, kept locally so visual checks do not depend on demo media.
  await page.route("**/seed/banner-side/*.webp", (route) => {
    const id = new URL(route.request().url()).pathname.split("/").pop();
    return route.fulfill({
      path: fileURLToPath(new URL(`./fixtures/banner-side/${id}`, import.meta.url)),
      contentType: "image/webp",
    });
  });
  let rows = banners;
  await page.route(/\/api\/catalog\/document(?:\?|$)/, (route) =>
    route.fulfill({
      json: { hasMaterials: true, catalogVersion: 1, count: 0, categories: [], brands: [], items: [], next: null },
    }),
  );
  await page.route(/\/api\/materials\/home(?:\?|$)/, (route) =>
    route.fulfill({ json: { banners: rows, collections: [], next: null, serverNow: Date.now() } }),
  );
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    for (const count of [1, 3]) {
      for (const banner of banners) {
        rows = count === 1 ? [banner] : banners;
        if (count === 1 || banner === banners[0]) await page.goto("/?shop=test2");
        const card = page.getByRole("article", { name: banner.title, exact: true });
        const image = card.locator("img");
        await expect(image).toBeVisible();
        await expect
          .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
          .toBe(true);
        await expect
          .poll(() => image.evaluate((img) => img.getBoundingClientRect().width / img.getBoundingClientRect().height))
          .toBeCloseTo(banner.photo.width / banner.photo.height, 2);
        const geometry = await image.evaluate((img: HTMLImageElement) => {
          const frame = img.parentElement;
          if (!frame) throw new Error("Нет обёртки фото");
          const photo = img.getBoundingClientRect(),
            mask = frame.getBoundingClientRect(),
            card = img.closest(".banner-card")?.getBoundingClientRect();
          if (!card) throw new Error("Нет баннера");
          return {
            photo: photo.toJSON(),
            mask: mask.toJSON(),
            card: card.toJSON(),
            gradient: getComputedStyle(frame).maskImage,
          };
        });
        expect(geometry.gradient).toMatch(/rgb\(0, 0, 0\) 28px\)/);
        for (const edge of ["left", "right", "top", "bottom"] as const)
          expect(Math.abs(geometry.mask[edge] - geometry.photo[edge]), `Маска на краю фото: ${edge}`).toBeLessThan(1);
        const scale = Math.min((geometry.card.width * 0.52) / banner.photo.width, 160 / banner.photo.height);
        expect(Math.abs(geometry.photo.width - banner.photo.width * scale)).toBeLessThan(1);
        expect(Math.abs(geometry.photo.height - banner.photo.height * scale)).toBeLessThan(1);
        expect(geometry.card.right - geometry.photo.right).toBeCloseTo(0, 1);
        if (width === 390) {
          await card.scrollIntoViewIfNeeded();
          await card.screenshot({ path: `test-results/banner-side/${banner.id}-${count}.png`, animations: "disabled" });
        }
      }
    }
  }
});

test("14.2: вложенная подборка, закрытый просмотр, публикация и обычная корзина; восстановление потерянного ответа @home-cart", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000);
  test.skip(!baseURL?.startsWith("http://127.0.0.1"), "Сессия создаётся только локальным E2E worker");
  const seller = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } }),
    buyer = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const suffix = String(Date.now());
  const title = `Баннер ${suffix.slice(-6)}`,
    collection = `Завтрак ${suffix.slice(-6)}`;
  let bannerId = "",
    collectionId = "",
    lostId = "",
    productId = "";
  const command = (path: string, input: unknown) =>
    seller.request.post(`/api/seller/materials${path}?shop=test2&store=test2`, {
      data: input,
      timeout: 5000,
      headers: { "Idempotency-Key": crypto.randomUUID() },
    });
  try {
    expect((await seller.request.post("/__e2e/test2/seller")).status()).toBe(204);
    const productName = `Товар 14.2 ${suffix.slice(-6)}`;
    const product = await seller.request.post("/api/seller/catalog/products?store=test2", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      data: {
        name: productName,
        description: "",
        ingredients: "",
        storageNotes: "",
        categoryId: null,
        brandId: null,
        status: "selling",
        recommendations: "off",
        recommendationIds: [],
        photos: [],
        variants: [
          { name: "1 шт.", priceMinor: 45000, oldPriceMinor: null, visible: true, stock: null },
          { name: "2 шт.", priceMinor: 90000, oldPriceMinor: null, visible: true, stock: null },
        ],
      },
    });
    expect(product.ok()).toBeTruthy();
    productId = (await product.json()).product.id;
    const page = await seller.newPage();
    await page.goto("/seller/banners/new?shop=test2&store=test2");
    await page.getByLabel("Заголовок", { exact: true }).fill(title);
    await page.getByLabel("Короткий текст").fill("Для вашего утра");
    await page.getByLabel("Убрать после", { exact: true }).fill("2099-12-05");
    await page.getByLabel("При нажатии").selectOption("collection");
    await page.getByRole("button", { name: /Выберите подборку/ }).click();
    await page.getByRole("button", { name: "+ Новая подборка", exact: true }).click();
    const nested = page.getByRole("dialog", { name: "Новая подборка", exact: true });
    await nested.getByLabel("Название", { exact: true }).fill(collection);
    await nested.getByRole("button", { name: "Добавить товары" }).click();
    const picker = page.getByRole("dialog", { name: "Добавить товары", exact: true });
    await picker.getByLabel("Поиск по каталогу", { exact: true }).fill(productName);
    await picker.getByRole("checkbox", { name: productName, exact: true }).check();
    await picker.getByRole("button", { name: /Готово · 1/ }).click();
    const created = page.waitForResponse(
      (r) => r.url().includes("/api/seller/materials/collections?") && r.request().method() === "POST",
    );
    await nested.getByRole("button", { name: "Сохранить", exact: true }).click();
    const savedCollection = await (await created).json();
    collectionId = savedCollection.id;
    await expect(nested).toBeHidden();
    await expect(page.getByLabel("Заголовок", { exact: true })).toHaveValue(title);
    await expect(page.getByLabel("Короткий текст")).toHaveValue("Для вашего утра");
    await page.getByRole("button", { name: "Предпросмотр", exact: true }).click();
    const preview = page.getByRole("dialog", { name: "Предпросмотр", exact: true });
    await expect(preview.getByRole("button", { name: title, exact: true })).toBeVisible();
    await preview.getByRole("button", { name: title, exact: true }).click();
    await expect(preview.getByRole("heading", { name: collection, exact: true })).toBeVisible();
    await expect(preview.getByRole("button", { name: "Добавить в корзину", exact: true })).toHaveCount(0);
    await preview.getByRole("button", { name: "Закрыть", exact: true }).click();
    const published = page.waitForResponse(
      (r) => r.url().includes("/api/seller/materials/banners?") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
    bannerId = (await (await published).json()).id;
    await expect(page.getByRole("heading", { name: "Баннеры", exact: true })).toBeVisible();
    await page.goto(`/seller/collections/${collectionId}?shop=test2&store=test2`);
    await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Подборки", exact: true })).toBeVisible();
    const publicPage = await buyer.newPage();
    await publicPage.clock.install({ time: new Date("2100-01-01T00:00:00Z") });
    await publicPage.goto("/?shop=test2");
    await publicPage.getByRole("button", { name: title, exact: true }).click();
    await expect(publicPage.getByRole("heading", { name: collection, exact: true })).toBeVisible();
    await publicPage.getByRole("button", { name: "Выбрать фасовку", exact: true }).first().click();
    const variants = publicPage.getByRole("dialog", { name: "Выберите фасовку", exact: true });
    await variants.getByRole("button", { name: "Добавить в корзину", exact: true }).first().click();
    await expect(variants.getByRole("button", { name: "Добавить одну штуку", exact: true })).toBeVisible();
    const cart = await buyer.request.get("/api/cart?shop=test2");
    expect(cart.ok()).toBeTruthy();
    expect((await cart.json()).lines).toHaveLength(1);
    // The server applies the command, but the browser loses its response. Reload repeats the exact attempt.
    await page.goto("/seller/banners/new?shop=test2&store=test2");
    const lost = `Ответ ${suffix.slice(-6)}`;
    await page.getByLabel("Заголовок", { exact: true }).fill(lost);
    let key = "";
    await page.route(
      "**/api/seller/materials/banners?*",
      async (route) => {
        if (route.request().method() !== "POST") {
          await route.continue();
          return;
        }
        key = route.request().headers()["idempotency-key"];
        const response = await route.fetch();
        lostId = (await response.json()).id;
        await route.abort("connectionfailed");
      },
      { times: 1 },
    );
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page.getByText("Проверяем сохранение", { exact: true })).toBeVisible();
    await page.reload();
    const repeated = page.waitForRequest(
      (r) => r.url().includes("/api/seller/materials/banners?") && r.method() === "POST",
    );
    await page.getByRole("button", { name: "Повторить", exact: true }).click();
    expect((await repeated).headers()["idempotency-key"]).toBe(key);
    await expect(page.getByRole("heading", { name: "Баннеры", exact: true })).toBeVisible();
    await expect(page.getByText(lost, { exact: true })).toHaveCount(1);
  } finally {
    for (const id of [lostId, bannerId])
      if (id) {
        const row = await seller.request.get(`/api/seller/materials/banners/${id}?store=test2`, { timeout: 5000 });
        if (row.ok()) await command(`/banners/${id}/delete`, { expectedVersion: (await row.json()).version });
      }
    if (collectionId) {
      const row = await seller.request.get(`/api/seller/materials/collections/${collectionId}?store=test2`, {
        timeout: 5000,
      });
      if (row.ok())
        await command(`/collections/${collectionId}/delete`, { expectedVersion: (await row.json()).version });
    }
    if (productId) {
      const row = await seller.request.get(`/api/seller/catalog/products/${productId}?store=test2`);
      if (row.ok()) {
        const links = await seller.request.get(`/api/seller/materials/links/${productId}?store=test2`);
        const removed = await seller.request.post("/api/seller/catalog/bulk?store=test2", {
          headers: { "Idempotency-Key": crypto.randomUUID() },
          data: {
            action: { kind: "delete" },
            products: [{ id: productId, revision: (await row.json()).revision }],
            linksVersions: { [productId]: (await links.json()).version },
          },
        });
        expect(removed.ok()).toBeTruthy();
      }
    }
    await Promise.all([seller.close(), buyer.close()]);
  }
});
