import { r6Detail, r6Fixture } from "./r6-fixture";
import { expect, test } from "./test";

test("Р6 Т-01/03/04/20: days, full chip counts, paging and return after a command", async ({ page }) => {
  const fixture = await r6Fixture(page);
  await page.goto("/seller/orders?shop=test2&store=test2");
  const cards = page.getByRole("button", { name: /^Открыть заказ №/ });
  await expect(cards).toHaveCount(6);
  await expect(page.getByText("Просрочены · 1", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Собрать · 2 из 5", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Скрыть", exact: true }).click();
  await expect(cards).toHaveCount(5);
  await page.getByRole("button", { name: "Показать ›", exact: true }).click();
  await expect(cards).toHaveCount(6);
  const calls = fixture.listCalls;
  await page.getByRole("button", { name: "Собираются · 4", exact: true }).click();
  await expect(cards).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Новые · 2", exact: true })).toBeVisible();
  expect(fixture.listCalls - calls).toBe(1);
  await page.getByRole("button", { name: "Все · 9", exact: true }).click();
  await page.getByRole("button", { name: "Показать ещё", exact: true }).click();
  await expect(cards).toHaveCount(9);
  const beforeReturn = fixture.listCalls;
  await page.getByRole("button", { name: "Собрать · 2 из 5", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Состав · 5 товаров", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(cards).toHaveCount(9);
  expect(fixture.listCalls).toBe(beforeReturn);
  await page.getByRole("button", { name: "Собрать · 2 из 5", exact: true }).click();
  await page.getByRole("button", { name: "Отметить собранным: Голубика 125 г", exact: true }).click();
  await expect(page.getByText("собрано 3", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(cards).toHaveCount(6);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByRole("button", { name: "Все · 9", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("Р6 Т-10/11/20: assembly defaults to orders; representations and day total reuse one response", async ({
  page,
}) => {
  const fixture = await r6Fixture(page);
  await page.goto("/seller/workday/packing?shop=test2&store=test2");
  await expect(page.getByRole("button", { name: "По заказам", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".r6-assembly-card")).toHaveCount(4);
  await expect(page.locator(".r6-assembly-card").filter({ hasText: "№131" })).toContainText("осталось собрать 3");
  await expect(page.locator(".r6-assembly-card").filter({ hasText: "№131" })).toContainText("Круассан ×2");
  const calls = fixture.packingCalls;
  await page.getByRole("button", { name: "По товарам", exact: true }).click();
  await expect(page.getByRole("button", { name: "Итого за день ›", exact: true })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await page.getByRole("button", { name: "Итого за день ›", exact: true }).click();
  await page.locator(".r6-product-total").filter({ hasText: "Круассан" }).first().click();
  await expect(page.getByRole("dialog")).toContainText("6 шт.");
  expect(fixture.packingCalls).toBe(calls);
  await page.getByRole("dialog").getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "По заказам", exact: true }).click();
  await page.locator(".r6-assembly-card").filter({ hasText: "№128" }).click();
  await expect(page.getByRole("heading", { name: "Заказ №128", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(page.getByRole("button", { name: "По заказам", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Р6 Т-06/07/13/14/15/16/22: long composition, money priority and rights at mobile widths", async ({ page }) => {
  const fixture = await r6Fixture(page);
  const detail = {
    ...r6Detail,
    balance: { ...r6Detail.balance, paidMinor: 200000, refundMinor: 16000 },
    lines: Array.from({ length: 12 }, (_, i) => ({ ...r6Detail.lines[i % 5], variantId: `long-${i}` })),
  };
  fixture.setDetail(detail);
  await page.goto("/seller/orders/128?shop=test2&store=test2");
  await expect(page.locator(".r6-footer")).toBeInViewport();
  await expect(page.locator(".r6-product-row")).toHaveCount(12);
  await expect(page.getByRole("button", { name: "Проверить перевод", exact: true })).toBeVisible();
  await expect(page.getByText("Клиент переплатил 160 ₽ — верните", { exact: true })).toBeVisible();
  await page.locator(".r6-money-buttons").getByRole("button", { name: "Ещё", exact: true }).click();
  await expect(page.getByRole("button", { name: "Вернул", exact: true })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Закрыть", exact: true }).click();
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  fixture.setDetail({ ...detail, permissions: { assembly: false, payments: false, chat: false } });
  await page.reload();
  await expect(page.locator(".r6-total")).toHaveCount(0);
  await expect(page.locator(".r6-product-row")).toHaveCount(12);
  await expect(page.getByRole("button", { name: "Отметить всё собранным", exact: true })).toHaveCount(0);
  await expect(page.locator(".r6-order")).not.toContainText("₽");
  await page.locator("#r6-order-actions").getByRole("button", { name: "Ещё", exact: true }).click();
  await expect(page.getByRole("button", { name: "Вернуть статус", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Отменить заказ", exact: true })).toBeVisible();
});
