import type { Page, Route } from "@playwright/test";
import type { PauseData } from "../src/features/seller/settings-api";
import { homeDays, homePacking, homePause, homePermissions, homeSales, homeShop, homeWork } from "./seller-home-data";
import { expect, test } from "./test";

async function fixture(page: Page, permissions = homePermissions) {
  await page.clock.setFixedTime(new Date("2026-12-09T06:20:00Z"));
  const requests: string[] = [],
    calls: string[] = [],
    writes: { key: string; body: unknown }[] = [];
  page.on("response", (response) => {
    const p = new URL(response.url()).pathname;
    if (p.startsWith("/api/seller/") && response.ok()) calls.push(p);
  });
  const state = {
    pause: structuredClone(homePause) as PauseData,
    workError: false,
    saveError: false,
    badge: 2,
    errors: new Set<string>(),
  };
  await page.route("**/api/seller/**", async (route: Route) => {
    const url = new URL(route.request().url()),
      path = url.pathname;
    requests.push(path);
    if ([...state.errors].some((s) => path.endsWith(s)))
      return route.fulfill({ status: 503, json: { error: { code: "INTERNAL", message: "Учебная ошибка" } } });
    if (path.endsWith("/cabinet")) {
      const shop = homeShop(permissions);
      return route.fulfill({ json: { telegramId: "100", current: shop, shops: [shop] } });
    }
    if (path.endsWith("/team/bot")) return route.fulfill({ json: { shopBot: null } });
    if (path.endsWith("/orders/live-ticket")) return route.fulfill({ json: { ticket: "home-test" } });
    if (path.endsWith("/orders/badge")) return route.fulfill({ json: { rev: 7, count: 3 } });
    if (path.endsWith("/chat/badge")) return route.fulfill({ json: { count: state.badge } });
    if (path.endsWith("/orders/workday"))
      return state.workError
        ? route.fulfill({ status: 503, json: { error: { code: "INTERNAL", message: "test" } } })
        : route.fulfill({ json: homeWork });
    if (path.endsWith("/orders/packing")) return route.fulfill({ json: homePacking });
    if (path.endsWith("/catalog/stock-summary"))
      return route.fulfill({ json: { version: 7, lowStockCount: 4, outOfStockCount: 2 } });
    if (path.endsWith("/statistics/summary")) return route.fulfill({ json: homeSales });
    if (path.endsWith("/statistics/days")) return route.fulfill({ json: homeDays });
    if (path.endsWith("/receiving/pause")) {
      if (route.request().method() === "PUT") {
        writes.push({ key: route.request().headers()["idempotency-key"], body: route.request().postDataJSON() });
        if (state.saveError) return route.abort();
      }
      return route.fulfill({ json: state.pause });
    }
    return route.fallback();
  });
  await page.routeWebSocket("**/api/seller/orders/live?*", () => {});
  return { calls, requests, writes, state };
}
export function sellerHomeCases() {
  test("SH-01/04/07/14/19/20–22/27: главная → прошлые заказы, оба вида/назад; 5 чтений и один badge", async ({
    page,
  }) => {
    const f = await fixture(page);
    await page.goto("/seller?store=teply-hleb");
    await expect(page.getByRole("button", { name: "Сборка сегодня, 7 заказов" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Вернуть деньги: 1/ })).toContainText("540");
    await expect(page.getByRole("img", { name: /Выручка по дням/ })).toBeVisible();
    const readers = [
      "/orders/workday",
      "/receiving/pause",
      "/statistics/summary",
      "/orders/packing",
      "/catalog/stock-summary",
      "/statistics/days",
      "/chat/badge",
    ];
    for (const reader of readers) expect(f.calls.filter((p) => p.endsWith(reader))).toHaveLength(1);
    for (const width of [360, 390, 412]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.locator("body").evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(width);
      expect(
        await page.locator(".sh-packing-track").evaluate((el) => el.getBoundingClientRect().width),
      ).toBeLessThanOrEqual(width - 24);
      const chips = page.locator(".sh-window-products").first();
      expect(await chips.getAttribute("data-visible-products")).toBe("2");
    }
    await page.getByRole("button", { name: "Прошлые дни · 2" }).click();
    const past = page.getByRole("region", { name: "С прошлых дней", exact: true });
    await expect(past.locator(".r6-product-total")).toHaveCount(3);
    await page.getByRole("button", { name: "По заказам", exact: true }).click();
    await expect(past.getByRole("button", { name: /№1038 · Ирина/ })).toBeVisible();
    await expect(past.getByText("Нужно было 7 декабря, 14:00–16:00", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "По товарам", exact: true }).click();
    await expect(page.locator(".r6-banner")).toContainText("С прошлых дней · 2");
    expect(f.calls.filter((p) => p.endsWith("/orders/packing"))).toHaveLength(1);
    await expect(past.locator(".r6-product-total")).toHaveCount(3);
    await past.locator(".r6-product-total").filter({ hasText: "Молоко" }).click();
    await expect(page.getByRole("dialog")).toContainText("7 декабря, 14:00–16:00");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^№1038 ·/ })
      .click();
    await expect(page).toHaveURL(/\/seller\/orders\/1038/);
    expect(new URL(page.url()).searchParams.get("back")).toContain("view=products");
  });
  test("SH-05/12/16: без orders чат независим; полная пауза без записи; admin без команд", async ({ page }) => {
    const f = await fixture(page, ["chat", "shop_settings"]);
    f.state.pause.methods.forEach((m) => {
      m.pause = {
        term: "hour",
        startedAt: Date.parse("2026-12-09T06:20:00Z"),
        until: Date.parse("2026-12-09T07:20:00Z"),
        message: "",
        showBanner: false,
      };
    });
    await page.goto("/seller?store=teply-hleb");
    await expect(page.getByRole("button", { name: /Ответить покупателям: 2/ })).toBeVisible();
    await page.getByRole("button", { name: "Открыть приём", exact: true }).click();
    await expect(page.locator(".sh-receiving")).toBeFocused();
    expect(f.writes).toHaveLength(0);
    expect(
      f.requests.some(
        (p) =>
          p.endsWith("/orders/workday") ||
          p.endsWith("/orders/packing") ||
          p.endsWith("/catalog/stock-summary") ||
          p.endsWith("/statistics/summary"),
      ),
    ).toBe(false);
    f.state.pause.adminPaused = true;
    await page.reload();
    await expect(page.getByText("Остановлено администратором").first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Возобновить|Открыть приём|Приостановить приём/ })).toHaveCount(0);
  });
  test("SH-10/12: неизвестный исход возобновления сохраняет ключ; обе точки имеют общий pending; ошибка workday не скрывает сборку", async ({
    page,
  }) => {
    const f = await fixture(page);
    f.state.workError = true;
    f.state.saveError = true;
    f.state.pause.methods[0].pause = {
      term: "hour",
      startedAt: Date.parse("2026-12-09T06:20:00Z"),
      until: Date.parse("2026-12-09T07:20:00Z"),
      message: "",
      showBanner: false,
    };
    await page.goto("/seller?store=teply-hleb");
    await expect(page.getByText("Не удалось загрузить рабочий день")).toBeVisible();
    await expect(page.getByRole("button", { name: "Сборка сегодня, 7 заказов" })).toBeVisible();
    await page.getByRole("button", { name: "Возобновить", exact: true }).first().click();
    await expect(page.getByRole("button", { name: "Проверить состояние", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Возобновить", exact: true }).first().click();
    await expect.poll(() => f.writes.length).toBe(2);
    expect(f.writes[0].key).toBe(f.writes[1].key);
    expect(f.writes[0].body).toEqual({ action: "resume", methods: ["delivery"], expectedRevision: 3 });
  });
  test("SH-02/08/12: семь независимых ошибок не скрывают соседей; неизвестное не становится нулём", async ({
    page,
  }) => {
    const f = await fixture(page);
    const cases = [
      ["/orders/workday", "Не удалось загрузить рабочий день"],
      ["/receiving/pause", "Не удалось загрузить состояние приёма"],
      ["/orders/packing", "Не удалось загрузить сборку"],
      ["/catalog/stock-summary", "Не удалось загрузить остатки"],
      ["/chat/badge", "Не удалось загрузить сообщения"],
      ["/statistics/summary", "Не удалось загрузить выручку"],
      ["/statistics/days", ""],
    ];
    for (const [source, message] of cases) {
      f.state.errors.clear();
      f.state.errors.add(source);
      await page.goto("/seller?store=teply-hleb");
      await page.reload();
      if (message) await expect(page.getByText(message, { exact: true })).toBeVisible();
      await expect(page.getByText("Срочных дел нет", { exact: true })).toHaveCount(0);
      if (source !== "/orders/packing")
        await expect(page.getByRole("button", { name: "Сборка сегодня, 7 заказов" })).toBeVisible();
      if (source === "/statistics/days") {
        await expect(page.getByText(/6.840.000/)).toBeVisible();
        await expect(page.getByRole("img", { name: /Выручка по дням/ })).toHaveCount(0);
      }
    }
    f.state.errors.clear();
    f.state.badge = 0;
    await page.route("**/api/seller/orders/workday?*", (route) =>
      route.fulfill({
        json: {
          ...homeWork,
          actions: { accept: 0, receipt: 0, payment: 0, overdue: 0 },
          refund: { count: 0, totalMinor: 0, detailsReadyCount: 0, detailsNeededCount: 0, cashCount: 0 },
        },
      }),
    );
    await page.reload();
    await expect(page.getByText("Срочных дел нет", { exact: true })).toBeVisible();
  });
}
