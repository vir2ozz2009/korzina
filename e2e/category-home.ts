import { expectCategoryFrames } from "./photo-frames";
import { type Browser, expect, type Page, test } from "./test";

async function categoryContext(browser: Browser, baseURL: string | undefined, ip: string) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: { "CF-Connecting-IP": ip },
  });
  // The local API fixture identity must not become a cross-origin image header.
  await context.route("https://media.demo.korzina.app/**", async (route) => {
    const headers = await route.request().allHeaders();
    delete headers["cf-connecting-ip"];
    await route.continue({ headers });
  });
  return context;
}
async function saveRailToggle(page: Page) {
  const saved = page.waitForResponse(
    (r) => r.url().includes("/api/seller/catalog/home-sections?") && r.request().method() === "POST",
  );
  await page.getByRole("switch", { name: "Показывать на главной" }).click();
  const response = await saved;
  expect(response.status(), await response.text()).toBe(200);
  await expect(page.getByRole("switch", { name: "Показывать на главной" })).toBeEnabled();
}

export function registerCategoryHomeTests() {
  test.describe("CAT-HOME", () => {
    test("CAT-HOME: категории как подборки, фото, порядок, независимые ленты и возврат при ошибке @home-cart", async ({
      browser,
      baseURL,
    }) => {
      test.setTimeout(90_000);
      test.skip(!baseURL?.startsWith("http://127.0.0.1"), "Нужна локальная сессия продавца");
      const seller = await categoryContext(browser, baseURL, "192.0.2.85");
      const buyer = await categoryContext(browser, baseURL, "192.0.2.86");
      const settingsPath = "/api/seller/catalog/home-sections?store=test2";
      let originalSections: { categories: boolean; collections: boolean } | undefined;
      try {
        expect((await seller.request.post("/__e2e/test2/seller")).status()).toBe(204);
        const page = await seller.newPage(),
          home = await buyer.newPage();
        originalSections = (await (await seller.request.get(settingsPath)).json()).sections;
        const groupsPath = "/api/seller/catalog/groups/categories?store=test2";
        const original = (await (await seller.request.get(groupsPath)).json()).groups;
        const bakery = original.find((c: { id: string }) => c.id === "bakery");
        await page.goto("/seller/showcase?shop=test2&store=test2");
        await page.getByRole("button", { name: /Категории Разделы на главной/ }).click();
        await expect(page.locator(".seller-list-cat .material-row")).toHaveCount(
          original.filter((c: { parentId: string | null }) => !c.parentId).length,
        );
        await expect(page.getByText("Нет товаров", { exact: true }).first()).toBeVisible();
        await page.locator(".row-open").filter({ hasText: bakery.name }).click();
        await expect(page.getByRole("heading", { name: bakery.name, exact: true })).toBeVisible();
        await page.getByRole("textbox", { name: "Название", exact: true }).fill("Полуфабрикаты");
        await expect(page.locator(".category-live .category-card")).toHaveAttribute("aria-label", "Полуфабрикаты");
        const auto = await page.locator(".category-live img").getAttribute("src");
        await page.getByRole("button", { name: /^(Изменить фото|Добавить фото)$/ }).click();
        await page
          .locator('input[type="file"]')
          .setInputFiles("e2e/fixtures/banner-side/a9b44c7f-3948-41ca-b294-84e5a9f0e717.webp");
        await expect(page.getByRole("button", { name: "Изменить кадр" })).toBeEnabled();
        await page.getByRole("button", { name: "Изменить кадр" }).click();
        await expect(page.getByText("Трафарет", { exact: true })).toHaveCount(0);
        const frame = page.getByRole("button", { name: "Положение кадра. Используйте клавиши со стрелками." });
        await expect(frame.getByRole("img")).toHaveJSProperty("naturalHeight", 1200);
        for (let step = 0; step < 10; step++) await frame.press("ArrowDown");
        await expect(page.getByRole("region", { name: "Предпросмотр кадра" }).locator("img")).toHaveCSS(
          "object-position",
          "50% 90%",
        );
        await page.getByRole("button", { name: "Готово", exact: true }).click();
        await page.getByRole("button", { name: "Готово", exact: true }).click();
        await page.getByRole("button", { name: "Сохранить", exact: true }).click();
        await expect(page.getByRole("heading", { name: "Категории", exact: true })).toBeVisible();
        await page.locator(".row-open").filter({ hasText: "Полуфабрикаты" }).click();
        await expect(page.locator(".category-live img")).not.toHaveAttribute("src", auto ?? "");
        await expect(page.locator(".category-live img")).toHaveCSS("object-position", "50% 90%");
        await page.getByRole("button", { name: "Изменить фото", exact: true }).click();
        await page.getByRole("button", { name: "Убрать своё фото" }).click();
        await expect(page.locator(".category-live img")).toHaveAttribute("src", auto ?? "");
        await page.getByRole("button", { name: "Готово", exact: true }).click();
        await page.getByRole("button", { name: "Сохранить", exact: true }).click();
        await expect(page.getByRole("heading", { name: "Категории", exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Ниже: Полуфабрикаты", exact: true }).click();
        await page.getByRole("button", { name: "Сохранить порядок", exact: true }).click();
        await expect(page.getByRole("button", { name: "Сохранить порядок", exact: true })).toHaveCount(0);
        const ordered = await page.locator(".row-open .text-label").allTextContents();
        await home.goto("/?shop=test2");
        for (const width of [360, 390, 412]) {
          await home.setViewportSize({ width, height: 844 });
          const rail = home.getByRole("navigation", { name: "Категории", exact: true });
          await expectCategoryFrames(rail);
          const caption = rail.locator('a[title="Полуфабрикаты"] .category-name');
          await expect(caption).toContainText("\u00ad");
          expect((await caption.textContent())?.replaceAll("\u00ad", "")).toBe("Полуфабрикаты");
          expect(await caption.evaluate((e) => e.scrollHeight <= e.clientHeight)).toBe(true);
        }
        const rail = home.getByRole("navigation", { name: "Категории", exact: true });
        await rail.getByRole("link").last().scrollIntoViewIfNeeded();
        const railOffset = await rail.evaluate((e) => e.scrollLeft);
        expect(railOffset).toBeGreaterThan(0);
        await rail.getByRole("link").last().click();
        await home.goBack();
        await expect(rail).toBeVisible();
        await expect.poll(() => rail.evaluate((e) => e.scrollLeft)).toBe(railOffset);
        await page.goto("/seller/categories?shop=test2&store=test2");
        const response = await seller.request.get(groupsPath);
        expect(
          (await response.json()).groups
            .filter((c: { parentId: string | null }) => !c.parentId)
            .map((c: { name: string }) => c.name),
        ).toEqual(ordered);
        await page.goto("/seller/showcase/categories?shop=test2&store=test2");
        const toggle = page.getByRole("switch", { name: "Показывать на главной" });
        await page.route("**/api/seller/catalog/home-sections?*", async (route) => {
          if (route.request().method() === "POST") await route.abort("connectionfailed");
          else await route.continue();
        });
        await toggle.click();
        await expect(page.getByRole("alert")).toHaveText("Не удалось сохранить");
        await expect(toggle).toBeChecked();
        await page.unroute("**/api/seller/catalog/home-sections?*");
        const retried = page.waitForResponse(
          (r) => r.url().includes("/api/seller/catalog/home-sections?") && r.request().method() === "POST",
        );
        await page.getByRole("button", { name: "Повторить", exact: true }).click();
        expect((await retried).status()).toBe(200);
        await expect(page.getByRole("alert")).toHaveCount(0);
        await expect(toggle).not.toBeChecked();
        await home.reload();
        await expect(home.getByRole("heading", { name: "Категории", exact: true })).toHaveCount(0);
        await home.goto("/categories?shop=test2");
        await expect(home.getByRole("heading", { name: "Каталог", exact: true })).toBeVisible();
        await home.getByRole("link", { name: "Полуфабрикаты", exact: true }).click();
        await expect(home.getByRole("heading", { name: "Полуфабрикаты", exact: true })).toBeVisible();
        await page.goto("/seller/showcase?shop=test2&store=test2");
        await expect(page.getByRole("button", { name: /Категории Скрыта с главной/ })).toBeVisible();
        await page.getByRole("button", { name: /Подборки Товары по теме/ }).click();
        await saveRailToggle(page);
        await expect(page.getByRole("switch", { name: "Показывать на главной" })).not.toBeChecked();
        await page.goto("/seller/showcase/categories?shop=test2&store=test2");
        await saveRailToggle(page);
        await expect(toggle).toBeChecked();
        await home.goto("/?shop=test2");
        await expect(home.getByRole("navigation", { name: "Категории", exact: true })).toBeVisible();
        await expect(home.getByRole("heading", { name: "Подборки", exact: true })).toHaveCount(0);
        await page.goto("/seller/collections?shop=test2&store=test2");
        await saveRailToggle(page);
        await expect(page.getByRole("switch", { name: "Показывать на главной" })).toBeChecked();
        await page.goto("/seller/showcase/categories/bakery?shop=test2&store=test2");
        await page.getByRole("textbox", { name: "Название", exact: true }).fill(bakery.name);
        await page.getByRole("button", { name: "Сохранить", exact: true }).click();
      } finally {
        try {
          if (originalSections) {
            const current = await (await seller.request.get(settingsPath)).json();
            if (JSON.stringify(current.sections) !== JSON.stringify(originalSections)) {
              const restored = await seller.request.post(settingsPath, {
                headers: { "Idempotency-Key": crypto.randomUUID() },
                data: { sections: originalSections, expectedRevision: current.revision },
              });
              expect(restored.ok()).toBeTruthy();
            }
          }
        } finally {
          await seller.close();
          await buyer.close();
        }
      }
    });

    test("CAT-HOME: создание, несохранённый ввод, скрытие и удаление с переносом @home-cart", async ({
      browser,
      baseURL,
    }) => {
      test.setTimeout(60_000);
      test.skip(!baseURL?.startsWith("http://127.0.0.1"), "Нужна локальная сессия продавца");
      const context = await categoryContext(browser, baseURL, "192.0.2.87");
      try {
        expect((await context.request.post("/__e2e/test2/seller")).status()).toBe(204);
        const page = await context.newPage();
        await page.goto("/seller/showcase/categories?shop=test2&store=test2");
        await page.getByRole("button", { name: "Создать", exact: true }).click();
        await page.getByRole("button", { name: "Сохранить", exact: true }).click();
        await expect(page.getByText("Введите название", { exact: true })).toBeVisible();
        const name = `Учебная категория ${Date.now()}`;
        await page.getByRole("textbox", { name: "Название", exact: true }).fill(name);
        await page.getByRole("button", { name: "Назад", exact: true }).click();
        await expect(page.getByRole("dialog", { name: "Выйти без сохранения?" })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        for (const width of [390, 320]) {
          await page.setViewportSize({ width, height: 844 });
          for (const fontSize of [16, 24]) {
            await page.evaluate((size) => {
              document.documentElement.style.fontSize = `${size}px`;
            }, fontSize);
            for (const label of ["Продолжить редактирование", "Выйти"]) {
              const action = page.getByRole("dialog", { name: "Выйти без сохранения?" }).getByRole("button", {
                name: label,
                exact: true,
              });
              expect(
                await action.evaluate((button) => {
                  const bounds = button.getBoundingClientRect();
                  const range = document.createRange();
                  range.selectNodeContents(button);
                  return [...range.getClientRects()].every(
                    (rect) =>
                      rect.left >= bounds.left - 1 &&
                      rect.right <= bounds.right + 1 &&
                      rect.top >= bounds.top - 1 &&
                      rect.bottom <= bounds.bottom + 1,
                  );
                }),
                `${label}: ${width}px, font ${fontSize}px`,
              ).toBe(true);
            }
          }
        }
        await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByRole("button", { name: "Продолжить редактирование", exact: true }).click();
        await expect(page.getByRole("textbox", { name: "Название", exact: true })).toHaveValue(name);
        const saved = page.waitForResponse(
          (r) => r.request().method() === "POST" && r.url().includes("/groups/categories?"),
        );
        await page.getByRole("button", { name: "Сохранить", exact: true }).click();
        const group = (await (await saved).json()).group;
        await page.locator(".row-open").filter({ hasText: name }).click();
        await page.getByRole("button", { name: "Скрыть", exact: true }).click();
        await expect(page.locator(".material-row").filter({ hasText: name })).toContainText("Скрыта");
        await page.locator(".row-open").filter({ hasText: name }).click();
        await page.getByRole("button", { name: "Показать", exact: true }).click();
        await expect(page.getByRole("heading", { name: "Категории", exact: true })).toBeVisible();
        const product = await context.request.post("/api/seller/catalog/products?store=test2", {
          headers: { "Idempotency-Key": crypto.randomUUID() },
          data: {
            name,
            description: "",
            ingredients: "",
            storageNotes: "",
            categoryId: group.id,
            brandId: null,
            status: "selling",
            recommendations: "off",
            recommendationIds: [],
            photos: [],
            variants: [{ name: "1 шт.", priceMinor: 1000, oldPriceMinor: null, visible: true, stock: null }],
          },
        });
        expect(product.ok()).toBeTruthy();
        const productId = (await product.json()).product.id;
        await page.reload();
        await page.locator(".row-open").filter({ hasText: name }).click();
        await page.getByRole("button", { name: "Удалить категорию", exact: true }).click();
        const dialog = page.getByRole("dialog", { name: "Удалить категорию?", exact: true });
        await dialog.getByRole("radio", { name: "Без категории", exact: true }).click();
        await dialog.getByRole("button", { name: "Перенести и удалить", exact: true }).click();
        await expect(page.getByRole("heading", { name: "Категории", exact: true })).toBeVisible();
        await expect(page.locator(".row-open").filter({ hasText: name })).toHaveCount(0);
        expect(
          (await (await context.request.get(`/api/seller/catalog/products/${productId}?store=test2`)).json())
            .categoryId,
        ).toBeNull();
      } finally {
        await context.close();
      }
    });
  });
}
