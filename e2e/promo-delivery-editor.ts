import { expect, type Page } from "@playwright/test";
import { emptyR7Program } from "./r7-fixture";

export function deliveryEditor(page: Page) {
  const form = page.getByRole("dialog").filter({ has: page.locator(".r7-promo-form") });
  const field = async (name: string, value: string, input = name, trigger: string | RegExp = `Изменить: ${name}`) => {
    await form.getByRole("button", { name: trigger, exact: true }).click();
    const sheet = page.getByRole("dialog").last();
    await sheet.getByRole("textbox", { name: input, exact: true }).fill(value);
    await sheet.getByRole("button", { name: "Готово", exact: true }).click();
  };
  const preview = async () => {
    await form.getByRole("button", { name: /Проверить и (опубликовать|сохранить)/ }).click();
    await page.getByRole("button", { name: "Посмотреть, как видит покупатель" }).click();
    await expect(page.getByRole("heading", { name: "Корзина", exact: true })).toBeVisible();
    await expect(page.locator("details")).not.toHaveAttribute("open", "");
    await expect(page.getByText("Томаты", { exact: true })).toBeVisible();
  };
  return { form, field, preview };
}

export async function stubDeliveryPrograms(page: Page) {
  await page.route(/\/api\/seller\/(cashback|favorite-product|referrals)(?:\?|$)/, (route) =>
    route.fulfill({ json: { ...emptyR7Program(new URL(route.request().url()).pathname), currency: "RUB" } }),
  );
  await page.route(/\/api\/seller\/orders\/(badge|live-ticket)(?:\?|$)/, (route) =>
    route.fulfill({ json: { count: 0, ticket: "fixture" } }),
  );
  await page.routeWebSocket(/\/api\/seller\/orders\/live(?:\?|$)/, () => {});
}
