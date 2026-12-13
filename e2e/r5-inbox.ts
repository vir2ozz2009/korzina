import type { APIRequestContext, Page } from "@playwright/test";
import { expect } from "@playwright/test";

export async function checkProfileInbox(page: Page, seller: APIRequestContext, number: number) {
  const text = `Р5 · Сообщение ${crypto.randomUUID()}`;
  const sent = await seller.post(`/api/seller/chat/${number}?store=test2`, {
    data: { text },
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  expect(sent.ok(), await sent.text()).toBe(true);
  await page.goto("/profile?shop=test2");
  await page.getByRole("button", { name: /^Сообщения/u }).click();
  await expect(page).toHaveURL(/\/chats\?shop=test2$/u);
  const row = page.locator(".message-row").filter({ hasText: `Заказ №${number}` });
  await expect(row).toContainText(text);
  await expect(row.locator(".count-badge")).toHaveText("1");
  await row.click();
  await expect(page.locator(".bubble", { hasText: text })).toBeVisible();
  await page.goBack();
  await expect(row.locator(".count-badge")).toHaveCount(0);
  await page.goto("/profile?shop=test2");
  await expect(page.getByRole("button", { name: "Сообщения", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Сообщения", exact: true }).click();
  await row.click();
}
