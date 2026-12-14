import { r6Detail, r6Fixture } from "./r6-fixture";
import { expect, test } from "./test";

test("Р6 D-R6-C01: completed/cancelled keep dates, money, filters, paging and return without active actions", async ({
  page,
}) => {
  await r6Fixture(page);
  const { r6Page, r6Now } = await import("./r6-data");
  const base = r6Page();
  const completed = [
    {
      ...base.orders[0],
      number: 127,
      name: "Елена",
      stage: "completed",
      method: "pickup",
      receivingAt: "2026-12-13T14:00",
      completedAt: r6Now,
      debtMinor: 10000,
      totalMinor: 78000,
      packed: 3,
    },
    {
      ...base.orders[0],
      number: 126,
      name: "Олег",
      stage: "cancelled",
      method: "delivery",
      receivingAt: "2026-12-13T18:00",
      completedAt: r6Now,
      refundMinor: 52000,
      totalMinor: 52000,
    },
    { ...base.orders[0], number: 121, stage: "completed", completedAt: r6Now - 86400000 },
  ];
  let query = new URLSearchParams();
  await page.route(/\/api\/seller\/orders(?:\?|$)/, (route) => {
    query = new URL(route.request().url()).searchParams;
    const orders = query.has("debt")
      ? [completed[0]]
      : query.has("cursor")
        ? completed.slice(2)
        : completed.slice(0, 2);
    return route.fulfill({
      json: { ...base, orders, cursor: !query.has("debt") && !query.has("cursor") ? "completed-next" : undefined },
    });
  });
  await page.route(/\/api\/seller\/orders\/127(?:\?|$)/, (route) =>
    route.fulfill({ json: { ...r6Detail, number: 127, stage: "completed" } }),
  );
  await page.goto("/seller/orders?shop=test2&store=test2&tab=completed");
  await expect(page.getByRole("heading", { name: "Сегодня, 14 декабря", exact: true })).toBeVisible();
  await expect(page.getByText("Получение 13 декабря", { exact: true })).toHaveCount(2);
  await expect(page.getByText("Долг клиента 100 ₽", { exact: true })).toBeVisible();
  await expect(page.getByText("Вернуть 520 ₽", { exact: true })).toBeVisible();
  await expect(page.getByText("Отменён", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Собрано /)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^(Принять|Собрать|Выдать|Доставлен|Передать курьеру)/ })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Показать ещё", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Открыть заказ №/ })).toHaveCount(3);
  await page.getByRole("button", { name: "Открыть заказ №127", exact: true }).click();
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Открыть заказ №/ })).toHaveCount(3);
  await page.getByRole("checkbox", { name: "Только с долгом", exact: true }).check();
  await expect(page.getByRole("button", { name: /^Открыть заказ №/ })).toHaveCount(1);
  expect(query.get("tab")).toBe("completed");
  expect(query.get("debt")).toBe("1");
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.route(/\/api\/seller\/cabinet(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        telegramId: "r6-no-money",
        shops: [],
        current: {
          id: "r6",
          slug: "test2",
          name: "Учебный магазин",
          status: "active",
          role: "staff",
          timeZone: "UTC",
          permissions: ["orders", "assembly"],
        },
      },
    }),
  );
  await page.reload();
  await expect(page.getByRole("button", { name: "Открыть заказ №127", exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Только с долгом", exact: true })).toHaveCount(0);
  await expect(page.locator(".r6-orders")).not.toContainText("₽");
});

test("Р6 CR-R6-A01: today includes visible past work in both views; partial totals, dates and return stay consistent", async ({
  page,
}) => {
  const fixture = await r6Fixture(page);
  const { r6Packing } = await import("./r6-data");
  const milk = r6Packing.windows[0].rows.find((row) => row.productId === "p1");
  if (!milk) throw new Error("Нет молока в фикстуре");
  const pastOrders = Array.from({ length: 51 }, (_, index) => {
    const number = index ? 199 + index : 128;
    const quantity = index === 0 ? 2 : index === 50 ? 3 : 1;
    return {
      number,
      name: index ? `Учебный ${index}` : "Анна",
      day: index % 2 ? "2026-12-01" : "2026-12-13",
      method: "delivery",
      window: "18:00-20:00",
      rows: [{ ...milk, quantity, orders: [{ number, name: "Анна", quantity, window: "18:00-20:00" }] }],
    };
  });
  let calls = 0,
    failMore = true,
    noPast = false,
    withToday = false;
  await page.route(/\/api\/seller\/orders\/packing(?:\?|$)/, (route) => {
    calls++;
    const query = new URL(route.request().url()).searchParams;
    const day = query.get("day") ?? r6Packing.today;
    if (query.has("cursor") && failMore) {
      failMore = false;
      return route.fulfill({ status: 503, json: { error: { code: "INTERNAL", message: "Повторите загрузку" } } });
    }
    return route.fulfill({
      json: {
        ...r6Packing,
        rev: 7,
        day,
        windows: withToday ? r6Packing.windows : [],
        past:
          day !== r6Packing.today
            ? undefined
            : {
                count: noPast ? 0 : 51,
                rows: noPast ? [] : query.has("cursor") ? pastOrders.slice(50) : pastOrders.slice(0, 50),
                cursor: noPast || query.has("cursor") ? undefined : "past-next",
              },
      },
    });
  });
  await page.goto("/seller/workday/packing?shop=test2&store=test2&past=hide");
  const section = page.getByRole("region", { name: "С прошлых дней", exact: true });
  await expect(section.locator(".r6-assembly-card")).toHaveCount(50);
  await expect(page.getByText("Сегодня всё собрано", { exact: true })).toHaveCount(0);
  await expect(section.getByText("Нужно было 13 декабря, 18:00–20:00", { exact: true }).first()).toBeVisible();
  await expect(section.getByText("Показано 50 из 51", { exact: true })).toBeVisible();
  const beforeView = calls;
  await page.getByRole("button", { name: "По товарам", exact: true }).click();
  await expect(section.locator(".r6-product-total")).toContainText("51 шт.");
  await section.locator(".r6-product-total").click();
  await expect(page.getByRole("dialog")).toContainText("13 декабря, 18:00–20:00");
  expect(calls).toBe(beforeView);
  await page.getByRole("dialog").getByRole("button", { name: /^№128/ }).click();
  await expect(page.getByRole("heading", { name: "Заказ №128", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(page.getByRole("button", { name: "По товарам", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await section.getByRole("button", { name: "Показать ещё", exact: true }).click();
  await expect(section.getByRole("alert")).toBeVisible();
  await section.getByRole("button", { name: "Показать ещё", exact: true }).click();
  await expect(section.locator(".r6-product-total")).toContainText("54 шт.");
  await expect(section.getByText("Показано 50 из 51", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "По заказам", exact: true }).click();
  await expect(section.locator(".r6-assembly-card")).toHaveCount(51);
  expect(fixture.packingCalls).toBe(0);
  withToday = true;
  await page.reload();
  await page.getByRole("button", { name: "По товарам", exact: true }).click();
  await page.getByRole("button", { name: "Итого за день ›", exact: true }).click();
  // Today's total stays 3; the overdue milk is in its separate section.
  await expect(
    page
      .locator(".r6-card")
      .filter({ has: page.getByRole("button", { name: "Итого за день ⌄", exact: true }) })
      .locator(".r6-product-total")
      .filter({ hasText: "Молоко" }),
  ).toContainText("3 шт.");
  noPast = true;
  withToday = false;
  await page.reload();
  await expect(section).toHaveCount(0);
  await expect(page.getByText("Сегодня всё собрано", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Завтра/ }).click();
  await expect(section).toHaveCount(0);
  await expect(page.getByText("На этот день собирать нечего", { exact: true })).toBeVisible();
});
