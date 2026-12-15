import { r7Fixture } from "./r7-fixture";
import { expect, test } from "./test";

test("Р7: полный реестр, 0/1/2+, статистика по открытию и рассылка из фактических условий", async ({ page }) => {
  const { trace } = await r7Fixture(page);
  await page.goto("/seller/promotions?shop=test2&store=test2");
  await page.getByRole("tab", { name: "Все", exact: true }).click();
  await expect(page.locator(".r7-all [data-mechanic]")).toHaveCount(14);
  expect(trace.pages).toContain("30");
  expect(trace.statistics).toHaveLength(0);
  await page
    .locator('[data-mechanic="amount"]')
    .getByRole("button", { name: /2 акции/ })
    .click();
  await expect(page.locator(".r7-list-card").getByRole("button", { name: "Большой заказ", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await page.locator('[data-mechanic="cashback"]').getByRole("button", { name: "Кэшбэк", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Кэшбэк", exact: true })).toBeVisible();
  await expect(page.getByText("18 450 ₽", { exact: true })).toBeVisible();
  await expect(page.getByText("Начислено", { exact: true })).toBeVisible();
  await expect(page.getByText("Списано", { exact: true })).toBeVisible();
  expect(trace.statistics.length).toBeGreaterThan(0);
  const initial = trace.statistics.length;
  await page.getByRole("button", { name: "30 дней ›", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "7 дней", exact: true }).click();
  await expect.poll(() => trace.statistics.length).toBeGreaterThan(initial);
  await page.getByRole("button", { name: "Выключить", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Оставить", exact: true }).click();
  expect(trace.commands).toHaveLength(0);
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Все", exact: true })).toHaveAttribute("aria-selected", "true");
  await page.locator('[data-mechanic="gift"]').getByRole("button", { name: "2+1", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Три по цене двух", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Рассказать покупателям/ }).click();
  await expect(page.getByRole("textbox", { name: "Заголовок", exact: true })).toHaveValue("3 по цене 2");
  await expect(page.getByRole("textbox", { name: "Текст сообщения", exact: true })).toHaveValue(
    /3 по цене 2 на томаты на ветке.*До 31 декабря/,
  );
  await expect(page.getByLabel("Открыть товар", { exact: true })).toBeChecked();
  expect(trace.broadcast).toBe(0);
});
test("Р7: запланированная акция без результатов, календарный срок и редактор без ранней записи", async ({ page }) => {
  const { trace } = await r7Fixture(page, "scheduled");
  await page.goto("/seller/promotions/gift-one?shop=test2&store=test2");
  await expect(page.getByText("20–31 декабря", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Результаты", exact: true })).toHaveCount(0);
  expect(trace.report).toBe(0);
  await page.getByRole("button", { name: "Изменить условия", exact: true }).click();
  await page.getByRole("button", { name: "Изменить: Купить", exact: true }).click();
  const dialog = page.getByRole("dialog").last();
  await dialog.getByRole("textbox", { name: "Купить", exact: true }).fill("3");
  await dialog.getByRole("button", { name: "Готово", exact: true }).click();
  expect(trace.commands).toHaveLength(0);
  await expect(page.locator(".r6-sentence")).toContainText("4 по цене 3");
});
