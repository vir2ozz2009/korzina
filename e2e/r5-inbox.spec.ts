import { placePickup } from "./seller-orders";
import { expect, test } from "./test";

test("Р5: профиль → сообщения → чат; чтение снимает непрочитанное", async ({ browser, baseURL }) => {
  const buyer = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const seller = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const schedule = "/__e2e/test2/workday";
  let configured = false;
  try {
    expect((await buyer.request.get("/api/shop?shop=test2")).ok()).toBe(true);
    expect((await buyer.request.post("/__e2e/test2/buyer")).status()).toBe(204);
    expect((await seller.request.post("/__e2e/test2/seller")).status()).toBe(204);
    expect((await seller.request.post(schedule, { data: "setup" })).status()).toBe(204);
    configured = true;
    const order = await placePickup(buyer.request, false);
    const text = `Р5 · Сообщение ${crypto.randomUUID()}`;
    expect(
      (
        await seller.request.post(`/api/seller/chat/${order.number}?store=test2`, {
          data: { text },
          headers: { "Idempotency-Key": crypto.randomUUID() },
        })
      ).ok(),
    ).toBe(true);
    const page = await buyer.newPage();
    await page.goto("/profile?shop=test2");
    await page.getByRole("button", { name: /^Сообщения/u }).click();
    await expect(page).toHaveURL(/\/chats\?shop=test2$/u);
    const row = page.locator(".message-row").filter({ hasText: `Заказ №${order.number}` });
    await expect(row).toContainText(text.slice(0, 120));
    await expect(row.locator(".count-badge")).toHaveText("1");
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/orders/${order.number}/chat\\?shop=test2$`));
    await expect(page.locator(".bubble", { hasText: text })).toBeVisible();
    await page.goBack();
    await expect(row.locator(".count-badge")).toHaveCount(0);
    await page.goto("/profile?shop=test2");
    await expect(page.getByRole("button", { name: "Сообщения", exact: true })).toBeVisible();
  } finally {
    try {
      if (configured) await seller.request.post(schedule, { data: "restore" });
    } finally {
      await Promise.all([buyer.close(), seller.close()]);
    }
  }
});
