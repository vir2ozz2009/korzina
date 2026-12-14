import { expect, type Page } from "@playwright/test";

export async function openSellerMoneyAction(page: Page, name: string) {
  const buttons = page.locator(".r6-money-buttons");
  await expect(buttons).toBeVisible();
  const main = buttons.getByRole("button", { name, exact: true });
  if (await main.count()) return main.click();
  await buttons.getByRole("button", { name: "Ещё", exact: true }).click();
  await page.getByRole("dialog", { name: "Деньги", exact: true }).getByRole("button", { name, exact: true }).click();
}
