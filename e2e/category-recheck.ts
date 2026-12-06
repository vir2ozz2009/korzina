import { expect, type Page } from "@playwright/test";
import { expectCategoryCards } from "./photo-frames";

/** Порядок из «Витрины» виден в предпросмотре и у покупателя; карточки одинаковые на 360/390/412. */
export async function checkCategoryOrder(page: Page, buyer: Page) {
  const order = page.getByRole("list", { name: "Порядок категорий" });
  const preview = page.getByRole("navigation", { name: "Категории", exact: true });
  const shopRail = buyer.getByRole("navigation", { name: "Категории", exact: true });
  async function swapFirstTwo() {
    await page.getByRole("button", { name: "Изменить порядок", exact: true }).click();
    const names = await order.locator("li > span").allTextContents();
    await page.getByRole("button", { name: `${names[0]}: ниже`, exact: true }).click();
    await expect(order.locator("li > span")).toHaveText([names[1], names[0], ...names.slice(2)]);
    for (const width of [412, 360, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await expectCategoryCards(preview);
    }
    await page.screenshot({ path: "test-results/seller-category-order-390.png", animations: "disabled" });
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page.getByRole("button", { name: "Изменить порядок", exact: true })).toBeVisible();
    return names;
  }
  const before = await swapFirstTwo();
  const shown = await preview.locator("[data-category-card] > span:last-child").allTextContents();
  await expect(async () => {
    await buyer.goto("/?shop=test2");
    await expect(shopRail.locator("[data-category-card] > span:last-child")).toHaveText(shown, { timeout: 2000 });
  }).toPass();
  for (const width of [360, 390, 412]) {
    await buyer.setViewportSize({ width, height: 844 });
    await expectCategoryCards(shopRail);
    await buyer.screenshot({ path: `test-results/category-rail-home-${width}.png`, animations: "disabled" });
  }
  // Вернуть исходный порядок общих тестовых данных.
  const after = await swapFirstTwo();
  expect(after.slice(0, 2)).toEqual([before[1], before[0]]);
  await buyer.close();
}
