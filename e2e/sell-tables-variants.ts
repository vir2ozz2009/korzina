import type { SellerProduct, SellerProductInput } from "../src/shared/contracts/seller-catalog";
import { expect, type Locator, type Page, test } from "./test";

async function checkVariantRows(page: Page, picker: Locator) {
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(() => picker.evaluate((el) => Math.round(el.getBoundingClientRect().width)))
      .toBe(Math.round(width * 0.7));
    const scroll = picker.locator(".b2-pop-scroll");
    expect(await scroll.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    for (const row of await picker.locator(".b2-variant-row").all()) {
      expect(await row.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length)).toBe(3);
      const action = row.locator(".b2-variant-action");
      const label = await row.locator(".b2-variant-label").boundingBox();
      const box = await action.boundingBox();
      if (!box || !label) throw new Error("Строка фасовки не видна");
      expect(box.width).toBeLessThanOrEqual(104);
      expect(box.y).toBeLessThan(label.y + label.height);
      for (const button of await action.getByRole("button").all()) {
        const rect = await button.boundingBox();
        if (!rect) throw new Error("Кнопка фасовки не видна");
        expect(rect.width).toBeLessThanOrEqual(104);
        expect(rect.height).toBeGreaterThanOrEqual(44);
      }
    }
  }
}

export function registerSellTablesVariantsTests() {
  test("BUG-044: одинаковый список у входа, просьба/снятие, ошибка и вложенная форма на заказ", async ({ page }) => {
    test.setTimeout(90_000);
    // Local scenarios share one server but represent independent clients.
    // Keep this buyer's real rate limit separate from preceding seller tests.
    if (test.info().project.use.baseURL?.startsWith("http://127.0.0.1:"))
      await page.setExtraHTTPHeaders({ "CF-Connecting-IP": "192.0.2.44" });
    expect((await page.request.post("/__e2e/test2/seller")).status()).toBe(204);
    // Earlier runs leave reusable study products; their inactive sale prices must not affect this fixture.
    const previous = await (await page.request.get("/api/seller/catalog/products?store=test2&q=Фасовки044")).json();
    for (const row of previous.items ?? []) {
      const old = (await (
        await page.request.get(`/api/seller/catalog/products/${row.id}?store=test2`)
      ).json()) as SellerProduct;
      if (!old.madeToOrder || !old.variants.some((v) => v.oldPriceMinor !== null)) continue;
      const body: SellerProductInput = {
        name: old.name,
        description: old.description,
        ingredients: old.ingredients,
        storageNotes: old.storageNotes,
        categoryId: old.categoryId,
        brandId: old.brandId,
        status: old.status,
        photos: old.photos.map((p) => ({ id: p.id })),
        recommendations: old.recommendations,
        recommendationIds: old.recommendationIds,
        madeToOrder: true,
        expectedRevision: old.revision,
        variants: old.variants.map((v) => ({
          id: v.id,
          name: v.name,
          priceMinor: v.priceMinor,
          oldPriceMinor: null,
          stock: v.stock,
          visible: v.visible,
        })),
      };
      expect(
        (
          await page.request.post(`/api/seller/catalog/products/${old.id}?store=test2`, {
            data: body,
            headers: { "Idempotency-Key": crypto.randomUUID() },
          })
        ).status(),
      ).toBe(200);
    }
    const name = `Фасовки044 ${Date.now()}`;
    const input: SellerProductInput = {
      name,
      description: "",
      ingredients: "",
      storageNotes: "",
      categoryId: "home",
      brandId: null,
      status: "selling",
      photos: [],
      recommendations: "off",
      recommendationIds: [],
      variants: [
        {
          name: "Очень длинное название учебной фасовки 500 г",
          priceMinor: 10000,
          oldPriceMinor: 15000,
          stock: 0,
          visible: true,
        },
        { name: "1 кг", priceMinor: 20000, oldPriceMinor: 30000, stock: 0, visible: true },
      ],
    };
    const response = await page.request.post("/api/seller/catalog/products?store=test2", {
      data: input,
      headers: { "Idempotency-Key": crypto.randomUUID() },
    });
    expect(response.status()).toBe(200);
    let { product } = (await response.json()) as { product: SellerProduct };
    const endpoints = [
      "/?shop=test2",
      "/catalog?shop=test2",
      `/search?shop=test2&q=${encodeURIComponent(name)}`,
      "/sales?shop=test2",
      `/p/${product.id}?shop=test2`,
    ];
    for (const href of endpoints) {
      await page.goto(href);
      const entry = href.startsWith("/p/")
        ? page.getByRole("button", { name: "Выбрать фасовку", exact: true })
        : page.getByRole("button", { name: `Выбрать фасовку: ${name}`, exact: true });
      await expect(entry).toBeVisible();
      await entry.scrollIntoViewIfNeeded();
      await entry.click();
      const picker = page.locator("dialog.b2-popover");
      await expect(picker).toBeVisible();
      await expect(picker.getByRole("button", { name: "Привезите ещё", exact: true })).toHaveCount(2);
      await checkVariantRows(page, picker);
      await picker.getByRole("button", { name: "Привезите ещё", exact: true }).first().click();
      await expect(picker.getByRole("button", { name: "Ждёте ✓", exact: true })).toBeVisible();
      await checkVariantRows(page, picker);
      await expect(picker.locator('[role="status"]').filter({ hasText: "Магазин увидит просьбу" })).toBeVisible();
      const scroll = picker.locator(".b2-pop-scroll");
      await scroll.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      expect(await scroll.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await picker.getByRole("button", { name: "Ждёте ✓", exact: true }).click();
      await page.keyboard.press("Escape");
      await expect(picker).toHaveCount(0);
      await expect(entry).toBeFocused();
    }
    // The same container survives first load, an API failure and retry.
    let fail = true;
    await page.route(new RegExp(`/api/catalog/products/${product.id}(?:\\?|$)`), async (route) => {
      if (fail) return route.fulfill({ status: 500, json: { error: { code: "INTERNAL", message: "Учебная ошибка" } } });
      return route.continue();
    });
    await page.goto(`/catalog?shop=test2&variants=${product.id}`);
    const picker = page.locator("dialog.b2-popover");
    await expect(picker).toBeVisible();
    await expect(picker.getByRole("button", { name: "Повторить", exact: true })).toBeVisible();
    fail = false;
    await picker.getByRole("button", { name: "Повторить", exact: true }).click();
    await expect(picker.getByRole("button", { name: "Привезите ещё", exact: true })).toHaveCount(2);
    await page.keyboard.press("Escape");
    // Ordinary buying and restock share the same three columns, including long names and old prices.
    const mixed = await page.request.post(`/api/seller/catalog/products/${product.id}?store=test2`, {
      data: {
        ...input,
        expectedRevision: product.revision,
        variants: product.variants.map((v, index) => ({
          id: v.id,
          name: v.name,
          priceMinor: v.priceMinor,
          oldPriceMinor: v.oldPriceMinor,
          stock: index ? 5 : 0,
          stockBaseline: { stock: v.stock, revision: v.stockRevision, purchased: v.purchased },
          visible: v.visible,
        })),
      },
      headers: { "Idempotency-Key": crypto.randomUUID() },
    });
    expect(mixed.status()).toBe(200);
    ({ product } = (await mixed.json()) as { product: SellerProduct });
    await page.goto(`/search?shop=test2&q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Выбрать фасовку: ${name}`, exact: true }).click();
    await expect(picker.getByRole("button", { name: "Привезите ещё", exact: true })).toHaveCount(1);
    await expect(picker.locator("del")).toHaveCount(2);
    await checkVariantRows(page, picker);
    await picker.getByRole("button", { name: "Добавить 1 кг", exact: true }).click();
    await expect(picker.locator("output")).toHaveText("1");
    await checkVariantRows(page, picker);
    await picker.getByRole("button", { name: "Убрать одну штуку", exact: true }).click();
    await page.keyboard.press("Escape");
    const made = await page.request.post(`/api/seller/catalog/products/${product.id}?store=test2`, {
      data: {
        ...input,
        madeToOrder: true,
        expectedRevision: product.revision,
        variants: product.variants.map((v) => ({
          id: v.id,
          name: v.name,
          priceMinor: v.priceMinor,
          oldPriceMinor: null,
          stock: v.stock,
          visible: v.visible,
        })),
      },
      headers: { "Idempotency-Key": crypto.randomUUID() },
    });
    expect(made.status()).toBe(200);
    expect((await page.request.post("/__e2e/test2/buyer")).status()).toBe(204);
    await page.goto(`/search?shop=test2&q=${encodeURIComponent(name)}`);
    const madeEntry = page.getByRole("button", { name: `Выбрать фасовку: ${name}`, exact: true });
    await madeEntry.click();
    await expect(picker).toBeVisible();
    await expect(picker.getByText("Цена по договорённости", { exact: true })).toHaveCount(2);
    await checkVariantRows(page, picker);
    const request = page
      .getByRole("dialog")
      .filter({ has: page.getByRole("textbox", { name: "Опишите, что нужно" }) })
      .last();
    for (const [index, method] of ["close", "Escape"].entries()) {
      const order = picker.getByRole("button", { name: "Заказать", exact: true }).nth(index);
      await order.click();
      const text = request.getByRole("textbox", { name: "Опишите, что нужно" });
      await expect(text).toBeEditable();
      await text.fill("Учебный заказ");
      await expect(text).toHaveValue("Учебный заказ");
      await text.fill("");
      await expect(request.getByRole("button", { name: "Отправить", exact: true })).toBeDisabled();
      if (method === "close") await request.getByRole("button", { name: "Закрыть", exact: true }).click();
      else await text.press(method);
      await expect(request).toHaveCount(0);
      await expect(picker).toBeVisible();
      await expect(order).toBeFocused();
    }
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
    await expect(madeEntry).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`/search\\?.*q=${encodeURIComponent(name)}`));
  });
}
