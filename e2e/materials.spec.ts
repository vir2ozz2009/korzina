import { expect, test } from "./test";

test.use({ screenshot: "off" });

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
    await publicPage
      .locator("article")
      .getByRole("button", { name: /^Выбрать фасовку:/ })
      .first()
      .click();
    const variants = publicPage.getByRole("dialog", { name: /^(?:Фасовки|Выберите фасовку)$/, exact: true });
    await variants
      .getByRole("button", { name: /^Добавить (?!одну штуку)/ })
      .first()
      .click();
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
