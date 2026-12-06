import { expect, type Page } from "@playwright/test";
import { expectCategoryFrames } from "./photo-frames";
export async function checkCategorySettings(page: Page, buyer: Page) {
  await page.getByRole("button", { name: /Категории Разделы на главной/ }).click();
  await expect(page.getByRole("switch", { name: "Показывать на главной" })).toBeChecked();
  await page
    .getByRole("button", { name: /^Ниже:/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Сохранить порядок", exact: true }).click();
  await expect(page.getByRole("button", { name: "Сохранить порядок", exact: true })).toHaveCount(0);
  for (const width of [360, 390, 412]) {
    await buyer.setViewportSize({ width, height: 844 });
    await buyer.goto("/?shop=test2");
    await expectCategoryFrames(buyer.getByRole("navigation", { name: "Категории", exact: true }));
  }
  await expect(page.getByRole("button", { name: /^(Маленькая|Широкая|Высокая|Большая)$/ })).toHaveCount(0);
  await buyer.close();
}
