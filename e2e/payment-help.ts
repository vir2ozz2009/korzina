import { expect, type Page } from "@playwright/test";
import { shopContactsInput } from "../src/shared/contracts/checkout";
export async function verifyPaymentHelp(page: Page, local: boolean) {
  const response = await page.request.get("/api/checkout/support?shop=test2");
  expect(response.ok()).toBe(true);
  const contacts = shopContactsInput.parse(await response.json());
  if (local) expect(contacts).toContainEqual({ title: "Поддержка demo", href: "mailto:shop@example.invalid" });
  if (contacts.length === 1) {
    await expect(page.getByRole("link", { name: "Помощь с заказом" })).toHaveAttribute("href", contacts[0].href);
    return;
  }
  await page.getByRole("button", { name: "Помощь с заказом" }).click();
  const help = page.getByRole("dialog", { name: "Помощь с заказом" });
  if (!contacts.length) await expect(help.getByText("Контакты магазина пока недоступны")).toBeVisible();
  for (const { title, href } of contacts)
    await expect(help.getByRole("link", { name: title, exact: true })).toHaveAttribute("href", href);
  await help.getByRole("button", { name: "Закрыть", exact: true }).click();
}
