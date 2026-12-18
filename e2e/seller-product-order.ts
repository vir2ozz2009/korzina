import type { SellerProductPage } from "../src/shared/contracts/seller-product-order";
import { expect, test } from "./test";

export function registerSellerProductOrderTests() {
  test("@home-cart 16.5: selection limit/reset, atomic first, keyboard/mouse order and retry after lost response", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    test.skip(!baseURL?.startsWith("http://127.0.0.1"), "Uses the existing local seller fixture");
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    const created: { id: string; revision: number }[] = [];
    try {
      expect((await context.request.post("/__e2e/test2/seller")).status()).toBe(204);
      const prefix = `Порядок 16.5 ${Date.now()}`;
      for (let i = 0; i < 34; i++) {
        const response = await context.request.post("/api/seller/catalog/products?store=test2", {
          headers: { "Idempotency-Key": crypto.randomUUID() },
          data: {
            name: `${prefix} ${i}`,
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
              {
                name: "Очень длинная фасовка 500 граммов",
                priceMinor: 123456789,
                oldPriceMinor: null,
                visible: true,
                stock: i % 7,
              },
            ],
          },
        });
        expect(response.status(), await response.text()).toBe(200);
        created.push((await response.json()).product);
      }
      const page = await context.newPage();
      await page.goto("/seller/products?shop=test2&store=test2");
      for (const width of [360, 390, 412]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(page.getByRole("button", { name: "Выбрать", exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        const meta = page.locator(".product-meta").first();
        await expect(meta).toBeVisible();
        expect(
          await meta
            .locator("b")
            .evaluate(
              (el) => el.getBoundingClientRect().right <= (el.parentElement?.getBoundingClientRect().right ?? 0) + 1,
            ),
        ).toBe(true);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole("searchbox").fill(prefix);
      await page.getByRole("button", { name: "Выбрать", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Выберите товары" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Действия", exact: true })).toBeDisabled();
      const boxes = page.getByRole("checkbox");
      await expect(boxes.first()).toHaveAccessibleName(new RegExp(prefix));
      await expect(boxes).toHaveCount(16);
      await page.getByRole("button", { name: "Показать ещё", exact: true }).click();
      await expect(boxes).toHaveCount(32);
      await page.getByRole("button", { name: "Показать ещё", exact: true }).click();
      await expect(boxes).toHaveCount(34);
      for (let i = 0; i < 32; i++) await boxes.nth(i).check();
      await expect(page.getByRole("heading", { name: "Выбрано 32" })).toBeVisible();
      await boxes.nth(32).click();
      await expect(page.getByText("Можно выбрать до 32 товаров", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Все", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Выбрано 32" })).toBeVisible();
      await page.getByRole("searchbox").fill(`${prefix} 1`);
      await expect(page.getByRole("heading", { name: "Выберите товары" })).toBeVisible();
      await page.getByRole("searchbox").fill(prefix);
      await expect(boxes.first()).toBeVisible();
      await boxes.nth(1).check();
      await boxes.nth(0).check();
      const firstRow = await boxes.first().getAttribute("aria-label");
      await page.getByRole("button", { name: "Действия", exact: true }).click();
      const sheet = page.getByRole("dialog");
      await expect(sheet.getByRole("button", { name: "Поставить первыми", exact: true })).toBeVisible();
      const menu = sheet.getByRole("button");
      expect((await menu.allTextContents()).indexOf("Поставить первыми")).toBe(
        (await menu.allTextContents()).indexOf("Показать") + 1,
      );
      await sheet.getByRole("button", { name: "Поставить первыми", exact: true }).click();
      await expect(sheet).toBeHidden();
      await expect(page.getByRole("heading", { name: "Выберите товары" })).toBeVisible();
      expect(await boxes.first().getAttribute("aria-label")).toBe(firstRow);
      await page.getByRole("button", { name: "Снять выбор", exact: true }).first().click();
      await page.getByRole("button", { name: "Порядок товаров", exact: true }).click();
      const heading = page.getByRole("heading", { name: "Порядок товаров" });
      await expect(heading).toBeVisible();
      expect(await heading.evaluate((el) => getComputedStyle(el).fontSize)).toBe("22px");
      const handles = page.getByRole("button", { name: /Перетащить:/ });
      const initial = (await handles.first().getAttribute("aria-label")) ?? "";
      await handles.first().focus();
      await page.keyboard.press("ArrowDown");
      await expect(handles.nth(1)).toHaveAttribute("aria-label", initial);
      await expect(handles.nth(1)).toBeFocused();
      await expect(page.getByRole("button", { name: "Готово", exact: true })).toBeEnabled();
      const firstBox = await handles.first().boundingBox(),
        secondBox = await handles.nth(1).boundingBox();
      if (!firstBox || !secondBox) throw new Error("Missing drag handles");
      await page.mouse.move(firstBox.x + 22, firstBox.y + 22);
      await page.mouse.down();
      await page.mouse.move(secondBox.x + 22, secondBox.y + 30, { steps: 8 });
      await page.mouse.up();
      await expect(handles.first()).toHaveAttribute("aria-label", initial);
      await expect(page.getByRole("button", { name: "Готово", exact: true })).toBeEnabled();
      let lost = true;
      const attempts: { key: string; body: string }[] = [];
      await page.route("**/api/seller/catalog/product-order?*", async (route) => {
        attempts.push({ key: route.request().headers()["idempotency-key"], body: route.request().postData() ?? "" });
        if (lost) {
          lost = false;
          await route.fetch();
          await route.abort("failed");
        } else await route.continue();
      });
      await handles.first().focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByText("Не удалось сохранить порядок", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Готово", exact: true })).toBeDisabled();
      await page.getByRole("button", { name: "Повторить", exact: true }).click();
      await expect(page.getByRole("button", { name: "Готово", exact: true })).toBeEnabled();
      expect(attempts).toHaveLength(2);
      expect(attempts[0]).toEqual(attempts[1]);
      const saved = (await (
        await context.request.get("/api/seller/catalog/products?store=test2")
      ).json()) as SellerProductPage;
      await page.reload();
      await expect(handles.first()).toHaveAttribute("aria-label", `Перетащить: ${saved.items[0].name}`);
      await page.getByRole("button", { name: "Готово", exact: true }).click();
      await expect(page.getByRole("searchbox")).toHaveValue(prefix);
    } finally {
      // Keep ordering fixtures out of later buyer/order scenarios.
      for (let i = 0; i < created.length; i += 32) {
        const response = await context.request.post("/api/seller/catalog/bulk?store=test2", {
          headers: { "Idempotency-Key": crypto.randomUUID() },
          data: {
            products: created.slice(i, i + 32).map(({ id, revision }) => ({ id, revision })),
            action: { kind: "hide" },
          },
        });
        expect(response.status()).toBe(200);
        expect((await response.json()).failed).toEqual([]);
      }
      await context.close();
    }
  });

  test("@home-cart 16.5: failed page preserves loaded rows, keyboard crosses page, conflict refreshes before another intent", async ({
    browser,
    baseURL,
  }) => {
    test.skip(!baseURL?.startsWith("http://127.0.0.1"), "Uses the existing local seller fixture");
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    try {
      await context.request.post("/__e2e/test2/seller");
      const page = await context.newPage();
      // Order signals can refetch the catalog and clear the injected pagination error.
      // This scenario exercises catalog retry/conflict; live orders have separate coverage.
      await page.routeWebSocket("**/api/seller/orders/live?*", () => {});
      let fail = true;
      await page.route("**/api/seller/catalog/products?*", async (route) => {
        if (new URL(route.request().url()).searchParams.has("cursor") && fail) {
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "INTERNAL", message: "Page unavailable" } }),
          });
        } else await route.continue();
      });
      await page.goto("/seller/product-order?shop=test2&store=test2");
      const handles = page.getByRole("button", { name: /Перетащить:/ });
      await expect(handles).toHaveCount(16);
      await page.getByRole("button", { name: "Показать ещё", exact: true }).click();
      await expect(page.getByText("Не удалось загрузить товары", { exact: true })).toBeVisible();
      await expect(handles).toHaveCount(16);
      fail = false;
      await page.getByRole("button", { name: "Повторить", exact: true }).click();
      await expect(handles).toHaveCount(32);
      const label = await handles.nth(15).getAttribute("aria-label");
      await handles.nth(15).focus();
      await page.keyboard.press("ArrowDown");
      await expect(handles.nth(16)).toHaveAttribute("aria-label", label ?? "");
      await expect(handles.nth(16)).toBeFocused();
      await expect(page.getByRole("button", { name: "Готово", exact: true })).toBeEnabled();
      let conflict = true;
      await page.route("**/api/seller/catalog/product-order?*", async (route) => {
        if (conflict) {
          conflict = false;
          const before = (await (
            await context.request.get("/api/seller/catalog/products?store=test2")
          ).json()) as SellerProductPage;
          const other = await context.request.post("/api/seller/catalog/product-order?store=test2", {
            headers: { "Idempotency-Key": crypto.randomUUID() },
            data: { expectedRevision: before.revision, action: { kind: "first", ids: [before.items[3].id] } },
          });
          expect(other.status()).toBe(200);
        }
        await route.continue();
      });
      await handles.first().focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByText("Порядок изменился, проверьте", { exact: true })).toBeVisible();
      const fresh = (await (
        await context.request.get("/api/seller/catalog/products?store=test2")
      ).json()) as SellerProductPage;
      await expect(handles.first()).toHaveAttribute("aria-label", `Перетащить: ${fresh.items[0].name}`);
      await expect(page.getByRole("button", { name: "Готово", exact: true })).toBeEnabled();
    } finally {
      await context.close();
    }
  });
}
