import { expect, test } from "./test";

export function registerSellerCapsuleTests() {
  test("SELL-MONEY-MORE: капсула, резерв, слои, редактор и клавиатура @home-cart", async ({ page, baseURL }) => {
    test.setTimeout(60_000);
    test.skip(!baseURL?.startsWith("http://127.0.0.1"), "Изолированная локальная сессия");
    await page.context().request.post("/__e2e/test2/seller");
    await page.route("**/api/seller/orders/badge?*", (route) => route.fulfill({ json: { rev: 1, count: 123456 } }));
    await page.goto("/seller/more?shop=test2&store=test2");
    const nav = page.getByRole("navigation", { name: "Кабинет продавца" });
    await expect(nav.getByRole("button")).toHaveCount(6);
    await expect(nav.getByRole("button", { name: "Заказы, требуют действия: 123456 заказов" })).toContainText("99+");
    for (const width of [360, 390, 412, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await nav.getByRole("button", { name: "Главная", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Главная", exact: true })).toBeVisible();
      const label = nav.locator(".smm-tab-title");
      expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      for (const button of await nav.getByRole("button").all()) {
        const box = await button.boundingBox();
        expect(box?.width).toBeGreaterThanOrEqual(44);
        expect(box?.height).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
      await nav.getByRole("button", { name: "Ещё", exact: true }).click();
      await expect(page.locator(".smm-more")).toBeVisible();
      for (const safe of [0, 34]) {
        await page.evaluate((safe) => document.documentElement.style.setProperty("--safe-bottom", `${safe}px`), safe);
        await expect
          .poll(() =>
            page.locator('[data-seller="true"]').evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom)),
          )
          .toBe(safe ? 106 : 84);
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        const menu = await nav.boundingBox(),
          last = await page.locator(".smm-more").boundingBox();
        expect(menu && last && menu.y - (last.y + last.height)).toBeGreaterThanOrEqual(11.5);
      }
    }
    await page.evaluate(() => document.documentElement.style.setProperty("--safe-left", "18px"));
    const rootBox = await page.locator('[data-seller="true"]').boundingBox();
    const insetBox = await nav.boundingBox();
    expect(insetBox?.x).toBeCloseTo((rootBox?.x ?? 0) + 30, 1);
    await page.evaluate(() => document.documentElement.style.setProperty("--safe-left", "0px"));
    for (const permissions of [["orders"], ["orders", "products"], ["orders", "products", "payments"]]) {
      await page.route("**/api/seller/cabinet?*", async (route) => {
        const response = await route.fetch();
        const data = await response.json();
        data.current.permissions = permissions;
        data.current.promotions = false;
        await route.fulfill({ response, json: data });
      });
      await page.reload();
      await expect(nav.getByRole("button")).toHaveCount(permissions.length + 2);
      for (const button of await nav.getByRole("button").all())
        expect((await button.boundingBox())?.width).toBeGreaterThanOrEqual(44);
      await page.unroute("**/api/seller/cabinet?*");
    }
    await page.reload();
    await expect(nav.getByRole("button")).toHaveCount(6);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => document.documentElement.style.setProperty("--safe-bottom", "0px"));
    const logout = page.getByRole("button", { name: "Выйти", exact: true });
    await logout.click();
    await expect(page.getByRole("dialog", { name: "Выйти из кабинета?" })).toBeVisible();
    await expect(nav).toHaveCount(0);
    await page.getByRole("button", { name: "Отмена", exact: true }).click();
    await expect(nav).toBeVisible();
    await nav.getByRole("button", { name: "Товары", exact: true }).click();
    const search = page.getByRole("searchbox");
    await search.focus();
    await expect(nav).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport, "height", { configurable: true, get: () => 450 });
      window.visualViewport?.dispatchEvent(new Event("resize"));
    });
    await expect(nav).toHaveCount(0);
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport, "height", { configurable: true, get: () => 844 });
      window.visualViewport?.dispatchEvent(new Event("resize"));
    });
    await expect(nav).toBeVisible();
    await page.getByRole("button", { name: "Добавить товар", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Название", exact: true })).toBeVisible();
    await expect(nav).toHaveCount(0);
    expect(await page.locator('[data-seller="true"]').evaluate((el) => getComputedStyle(el).paddingBottom)).toBe("0px");
    await page.getByRole("textbox", { name: "Название", exact: true }).fill("Черновик капсулы");
    await expect(page.getByRole("button", { name: "Сохранить", exact: true })).toBeVisible();
  });
}
