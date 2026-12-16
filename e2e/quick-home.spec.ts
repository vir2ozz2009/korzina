import type { ActiveOrders } from "../src/shared/contracts/buyer-order";
import { catalogData, orderFixture } from "./favorite-product-data";
import { setup } from "./favorite-product-page";
import { expect, test } from "./test";

test("14.5q: ленты, прежние переходы, фокус регулярного и возврат по номеру", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-08T12:00:00Z") });
  const f = await setup(page);
  await page.route(/\/api\/catalog\/live(?:\?|$)/u, (route) => route.fulfill({ json: catalogData().offers }));
  await page.addInitScript(() => localStorage.setItem("korzina:fixture-favorite:buyer", "1"));
  const plain = {
    number: 31,
    stage: "accepted" as const,
    time: { date: "2026-12-08", slotId: "16:00-18:00" },
    canEdit: true,
  };
  let orders: Extract<ActiveOrders, { data: unknown }>["data"]["orders"] = [
    plain,
    { ...plain, number: 30, changeId: "change" },
    { ...plain, number: 29, debtMinor: 300, currency: "VND", changeId: "change" },
    { ...plain, number: 28, debtMinor: 100, currency: "VND" },
  ];
  await page.route(/\/api\/orders\/active(?:\?|$)/u, (route) =>
    route.fulfill({ json: { rev: "2", data: { orders, count: orders.length, lastCompletedNumber: 104 } } }),
  );
  await page.route(/\/api\/regular-orders(?:\?|$)/u, (route) =>
    route.fulfill({
      json: {
        program: { active: true, version: 1, rateBps: 500 },
        enabled: true,
        telegram: true,
        promotions: true,
        period: 14,
        version: 1,
        selection: null,
        offer: null,
        cartRevision: 1,
      },
    }),
  );
  await page.route(/\/api\/orders\/\d+(?:\?|$)/u, (route) =>
    route.fulfill({
      json: {
        ...orderFixture(),
        number: Number(new URL(route.request().url()).pathname.split("/").pop()),
        compositionAccess: { allowed: true, floor: "none", paidMinor: 0 },
      },
    }),
  );
  await page.route(/\/api\/orders\/104\/repeat(?:\?|$)/u, (route) =>
    route.fulfill({ json: { lines: [], check: "current", expectedCartRevision: 1 } }),
  );
  await page.goto("/?shop=test2");
  const quick = page.getByRole("region", { name: "Быстрые разделы" });
  await expect(quick.getByRole("button")).toHaveText(
    ["Заказы", "Повторить заказ", /Кэшбэк/u, "Любимый товар", "Избранное", "Скидки", "Регулярный заказ"],
    { timeout: 15000 },
  );
  const rail = page.getByRole("region", { name: "Активные заказы" });
  expect(
    await rail.locator("article").evaluateAll((items) => items.map((item) => item.getAttribute("data-rail-item"))),
  ).toEqual(["30", "29", "28", "31"]);
  await expect(rail.getByRole("button", { name: "Изменить заказ" })).toHaveCount(0);
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page
        .locator(".q145-order")
        .first()
        .evaluate((e) => e.getBoundingClientRect().width),
    ).toBe(264);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect(await page.locator(".q145-home header").evaluate((e) => e.getBoundingClientRect().height)).toBe(44);
  }
  await quick.getByRole("button", { name: "Регулярный заказ", exact: true }).click();
  await expect(page).toHaveURL(/\/profile.*#regular-order$/u);
  await expect(page.getByRole("region", { name: "Регулярный заказ" })).toBeFocused();
  await page.goBack();
  await expect(quick.getByRole("button", { name: "Регулярный заказ", exact: true })).toBeFocused();
  await rail.getByRole("button", { name: /Магазин предлагает замену.*Заказ №29/u }).click();
  await expect(page).toHaveURL(/\/orders\/29/u);
  await page.goBack();
  const thirty = rail.locator('[data-rail-item="30"] button');
  await thirty.focus();
  await thirty.click();
  await expect(page).toHaveURL(/\/orders\/30\?[^#]*focus=composition/u);
  orders = [{ ...plain, number: 30, debtMinor: 500, currency: "VND" }, orders[2], orders[3], plain];
  await page.clock.fastForward(31_000);
  await page.goBack();
  await expect(rail.locator("article").first()).toHaveAttribute("data-rail-item", "29");
  await expect(rail.locator('[data-rail-item="30"] button')).toBeFocused();
  await quick.getByRole("button", { name: "Повторить заказ", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Повторить заказ", exact: true })).toBeVisible();
  await expect(page.getByText("Нет товаров, которые можно добавить")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goBack();
  await expect(quick).toBeVisible();
  for (const [label, path] of [
    ["Кэшбэк", "/profile/cashback"],
    ["Любимый товар", "/profile/favorite-product"],
    ["Избранное", "/favorites"],
  ]) {
    await quick.getByRole("button", { name: new RegExp(`^${label}`) }).click();
    await expect(page).toHaveURL(new RegExp(path));
    await page.goBack();
    await expect(quick.getByRole("button", { name: new RegExp(`^${label}`) })).toBeFocused();
  }
  orders = [plain];
  await quick.getByRole("button", { name: "Регулярный заказ", exact: true }).click();
  await page.clock.fastForward(31_000);
  await page.goBack();
  await expect(rail.locator("article")).toHaveCount(1);
  expect(await rail.locator("article").evaluate((e) => e.getBoundingClientRect().width)).toBe(
    await rail.evaluate((e) => e.getBoundingClientRect().width),
  );
  expect(f.calls.filter((c) => c.body && !c.path.includes("/auth/") && c.path !== "/api/favorites/tiles")).toHaveLength(
    0,
  );
});

test("14.5q: будущий/истёкший любимый и обновление открытой шторки без команды", async ({ page }) => {
  const f = await setup(page);
  let choice = "none";
  let fail = false;
  const now = Date.now();
  const assignment = (productId: string, startAt: number, effectiveEndAt: number | null) => ({
    productId,
    startAt,
    effectiveEndAt,
    timeZone: "Europe/Moscow",
  });
  await page.route(/\/api\/favorite-product(?:\?|$)/u, (route) => {
    if (fail) return route.fulfill({ status: 503, json: { error: { message: "Не удалось обновить" } } });
    const original = f.route(new URL(route.request().url()), undefined) as object;
    return route.fulfill({
      json: {
        ...original,
        current:
          choice === "active"
            ? assignment("kefir", now - 1000, null)
            : choice === "expired"
              ? assignment("kefir", now - 2000, now - 1000)
              : null,
        future: choice === "future" ? assignment("kefir", now + 86400000, null) : null,
        activeProductId: choice === "active" ? "kefir" : null,
        hasSelection: choice !== "none",
      },
    });
  });
  await page.goto("/p/granola?shop=test2");
  const choose = page.getByRole("button", { name: "Выбрать", exact: true });
  await expect(choose).toBeVisible();
  await choose.click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Выбрать товар", exact: true })).toBeVisible();
  choice = "future";
  await page.evaluate(() => window.dispatchEvent(new Event("korzina:pricing")));
  await expect(choose).toHaveCount(0);
  await expect(page.getByRole("dialog").getByRole("button", { name: "Выбрать товар", exact: true })).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "Понятно", exact: true }).click();
  choice = "expired";
  await page.evaluate(() => window.dispatchEvent(new Event("korzina:pricing")));
  await expect(choose).toBeVisible();
  fail = true;
  await page.evaluate(() => window.dispatchEvent(new Event("korzina:pricing")));
  await expect(choose).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Повторить", exact: true }).first()).toBeVisible();
  expect(f.calls.filter((c) => c.path === "/api/favorite-product" && c.body)).toHaveLength(0);
});
