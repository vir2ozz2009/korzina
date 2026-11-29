import { expect, test } from "@playwright/test";

test("13.1: personal offers appear in the common promotions list and filter", async ({ page }) => {
  const shop = {
    id: "fixture",
    slug: "test2",
    name: "Учебный магазин",
    status: "active",
    role: "owner",
    promotions: true,
    permissions: ["orders", "payments", "chat"],
    timeZone: "Asia/Ho_Chi_Minh",
  };
  await page.route(/\/api\/seller\//u, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/seller/cabinet")
      return route.fulfill({ json: { telegramId: "fixture", current: shop, shops: [shop] } });
    if (url.pathname === "/api/seller/promotions")
      return route.fulfill({
        json: {
          currency: "VND",
          prices: [],
          nextOffset: null,
          offers: [
            {
              id: "personal",
              revision: 1,
              status: "active",
              used: 0,
              orders: 0,
              savingsMinor: 0,
              terms: {
                name: "Скидка",
                kind: "automatic",
                discount: { type: "percent", value: 1000 },
                scope: { type: "all" },
                confirmed: true,
              },
              personalListing: {
                recipientId: "ref",
                recipientName: "Учебный покупатель",
                goal: "next",
                status: "active",
              },
            },
          ],
        },
      });
    if (url.pathname === "/api/seller/promotions/catalog")
      return route.fulfill({ json: { variants: [], categories: [] } });
    if (url.pathname === "/api/seller/personal-offers/recipients")
      return route.fulfill({
        json: {
          items: [{ id: "ref", displayName: "Учебный покупатель", phone: null, lastOrderAt: 1795924800000 }],
          nextCursor: null,
        },
      });
    if (url.pathname === "/api/seller/personal-offers")
      return route.fulfill({ json: { items: [], permanent: null, nextCursor: null } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/seller/promotions?store=test2");
  await expect(page.getByRole("button", { name: /Личное · Учебный покупатель/u })).toBeVisible();
  await page.getByLabel("Вид акции").selectOption("personal");
  await expect(page.getByLabel("Поиск покупателя")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.location.pathname)).toBe("/seller/promotions");
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.screenshot({ path: `test-results/personal-promotions-${width}.png`, animations: "disabled" });
  }
  await page.getByRole("button", { name: "Создать акцию" }).click();
  await expect(page.getByRole("button", { name: "Личное предложение", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Личное предложение", exact: true }).click();
  await page.getByRole("button", { name: /Учебный покупатель/u }).click();
  await expect(page.getByLabel("Размер скидки")).toBeVisible();
  await page.getByLabel("Размер скидки").fill("10");
  await page.getByRole("dialog").getByRole("button", { name: "Назад" }).click();
  await page.getByRole("button", { name: /Учебный покупатель/u }).click();
  await expect(page.getByLabel("Размер скидки")).toHaveValue("10");
});

test("13.1: manager without orders selects an audience and opens its example", async ({ page }, testInfo) => {
  const shop = {
    id: "fixture",
    slug: "test2",
    name: "Учебный магазин",
    status: "active",
    role: "employee",
    teamRole: "manager",
    promotions: true,
    permissions: [],
    timeZone: "Asia/Ho_Chi_Minh",
  };
  let forbiddenReads = 0;
  await page.route(/\/api\/seller\//u, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/seller/cabinet")
      return route.fulfill({ json: { telegramId: "fixture", current: shop, shops: [shop] } });
    if (path === "/api/seller/customers") {
      forbiddenReads++;
      return route.fulfill({ status: 403, json: {} });
    }
    if (path === "/api/seller/promotions")
      return route.fulfill({ json: { currency: "VND", prices: [], nextOffset: null, offers: [] } });
    if (path === "/api/seller/promotions/catalog")
      return route.fulfill({
        json: { variants: [{ id: "v1", name: "1 л", productId: "p1", productName: "Молоко" }], categories: [] },
      });
    if (path === "/api/seller/personal-offers/audience")
      return route.fulfill({
        json: {
          items: [{ id: "ref", displayName: "Анна", phone: null, telegramUsername: null, confirmed: true }],
          totalCount: 1,
          eligibleCount: 1,
          revision: "1",
          filterDate: "2026-11-29",
          nextCursor: null,
        },
      });
    if (path === "/api/seller/personal-offers/example-recipient")
      return route.fulfill({ json: { recipient: { id: "ref", displayName: "Анна" } } });
    if (path === "/api/seller/personal-offers/example-source") return route.fulfill({ json: { lines: [] } });
    if (path === "/api/seller/personal-offers/example") {
      expect(route.request().postDataJSON()).toMatchObject({
        draft: { recipientId: "ref" },
        lines: [{ variantId: "v1", quantity: 1 }],
      });
      return route.fulfill({
        json: {
          before: { totalMinor: 80000 },
          after: {
            totalMinor: 80000,
            adjustments: [{ label: "Личная скидка", amount: -20000 }],
            lines: [
              {
                variantId: "v1",
                productId: "p1",
                name: "Молоко",
                unit: "1 л",
                quantity: 1,
                priceMinor: 100000,
                totalMinor: 80000,
                available: true,
                image: { src: "/assets/catalog/milk-17d18e5d1f46-400.webp" },
              },
            ],
          },
          excluded: [],
          exampleProblem: null,
          winner: { label: "Личная скидка 20%" },
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/seller/promotions?store=test2");
  await page.getByRole("button", { name: "Создать акцию" }).click();
  await page.getByRole("button", { name: "Пригласить за следующей покупкой" }).click();
  await page.getByRole("button", { name: /Вернуть покупателей/u }).click();
  await expect(page.getByRole("checkbox", { name: /Анна/u })).toBeVisible();
  await expect(page.getByText(/В работе/u)).toHaveCount(0);
  await page.getByRole("checkbox", { name: /Анна/u }).check();
  await page.getByRole("button", { name: "Выдать предложение · 1" }).click();
  await page.getByLabel("Размер скидки").fill("10");
  await page.getByRole("button", { name: "Посмотреть в корзине" }).click();
  await expect(page.getByText("Пример для Анна · ref. У других покупателей итог может отличаться.")).toBeVisible();
  await page.getByRole("button", { name: "Изменить товары" }).click();
  await expect(page.getByRole("dialog", { name: "Товары для примера" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Молоко · 1 л" }).check();
  await page.getByRole("dialog", { name: "Товары для примера" }).getByRole("button", { name: "Назад" }).click();
  await expect(page.getByRole("dialog", { name: "Корзина · пример" })).toBeVisible();
  await page.getByRole("button", { name: "Изменить товары" }).click();
  await expect(page.getByRole("checkbox", { name: "Молоко · 1 л" })).toBeChecked();
  await page.getByRole("button", { name: "Готово" }).click();
  await expect(page.getByRole("dialog", { name: "Корзина · пример" })).toBeVisible();
  await page.getByRole("button", { name: "Рассчитать" }).click();
  await expect(page.getByText("Личная скидка 20%")).toBeVisible();
  await expect(page.getByText(/100\s*000/u).first()).toBeVisible();
  await expect
    .poll(() => page.getByRole("img", { name: "Молоко" }).evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await expect(
    page
      .getByText("Итого с предложением")
      .locator("..")
      .getByText(/80\s*000/u),
  ).toBeVisible();
  const path = "test-results/group-example-390.png";
  await page.screenshot({ path, animations: "disabled" });
  await testInfo.attach("group-example-390.png", { path, contentType: "image/png" });
  expect(forbiddenReads).toBe(0);
});
