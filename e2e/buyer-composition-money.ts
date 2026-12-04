import { type Browser, expect } from "@playwright/test";
import type { BuyerOrder } from "../src/shared/contracts/buyer-order";
import type { SellerOrder } from "../src/shared/contracts/seller-order";
import { formatMinor } from "../src/shared/money";
import { placePickup } from "./seller-orders";

export async function checkBuyerCompositionMoney(browser: Browser, baseURL: string) {
  const buyer = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: { "CF-Connecting-IP": "192.0.2.153" },
  });
  const seller = await browser.newContext({ baseURL, extraHTTPHeaders: { "CF-Connecting-IP": "192.0.2.154" } });
  const setup = "/__e2e/test2/workday";
  let number: number | undefined;
  let originalMinimum: number | undefined;
  const minimum = async (amount?: number) => {
    const current = await (await seller.request.get("/api/seller/receiving/settings?store=test2")).json();
    if (amount === undefined) return current.minimumMinor as number;
    const response = await seller.request.put("/api/seller/receiving/settings?store=test2", {
      data: {
        expectedRevision: current.revision,
        delivery: current.delivery,
        pickup: current.pickup,
        requiredDetails: current.requiredDetails,
        minimumMinor: amount,
      },
      headers: { "Idempotency-Key": crypto.randomUUID() },
    });
    expect(response.ok(), await response.text()).toBe(true);
    return amount;
  };
  try {
    await buyer.request.get("/api/shop?shop=test2");
    expect((await buyer.request.post("/__e2e/test2/buyer")).status()).toBe(204);
    expect((await seller.request.post("/__e2e/test2/seller")).status()).toBe(204);
    expect((await seller.request.post(setup, { data: "setup" })).status()).toBe(204);
    originalMinimum = await minimum();
    await minimum(0);
    const original = await placePickup(buyer.request, true);
    number = original.number;
    const step = async (data: object) => {
      const current = (await (
        await seller.request.get(`/api/seller/orders/${number}?store=test2`)
      ).json()) as SellerOrder;
      const response = await seller.request.post(`/api/seller/orders/${number}/transition?store=test2`, {
        data: { ...data, expectedRevision: current.revision },
        headers: { "Idempotency-Key": crypto.randomUUID() },
      });
      expect(response.ok(), await response.text()).toBe(true);
    };
    await step({ action: "accept" });
    await step({ action: "recordPayment", method: "transfer", amountMinor: original.totalMinor });
    const page = await buyer.newPage();
    await page.goto(`/orders/${number}?shop=test2`);
    await page.getByRole("button", { name: "Изменить заказ", exact: true }).click();
    for (const width of [360, 390, 412]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Увеличить количество", exact: true }).click();
    const unit = original.lines[0].priceMinor;
    await page
      .getByRole("button", { name: `Сохранить · доплатить ${formatMinor(unit, original.currency)}`, exact: true })
      .click();
    const topUp = page.getByRole("dialog", { name: "Доплата", exact: true });
    await expect(topUp).toBeVisible();
    await expect(topUp.getByRole("button", { name: "Прикрепить чек", exact: true })).toBeVisible();
    await topUp.getByRole("button", { name: "К заказу", exact: true }).click();
    await expect(
      page.getByText(`Нужно доплатить ${formatMinor(unit, original.currency)}`, { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Изменить заказ", exact: true }).click();
    await page.getByRole("button", { name: "Уменьшить количество", exact: true }).click();
    await page.getByRole("button", { name: "Уменьшить количество", exact: true }).click();
    await page
      .getByRole("button", { name: `Сохранить · вернём ${formatMinor(unit, original.currency)}`, exact: true })
      .click();
    const refund = page.getByRole("dialog", { name: "Реквизиты для возврата", exact: true });
    await expect(refund).toBeVisible();
    await expect(refund.getByRole("heading", { name: "Реквизиты для возврата", exact: true })).toHaveCount(1);
    await refund.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(refund.getByText("Введите реквизиты или добавьте фото QR", { exact: true })).toBeVisible();
    await refund.getByRole("textbox", { name: "Реквизиты", exact: true }).fill("Тестовые реквизиты 15.3");
    await refund.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(page.getByText("Реквизиты переданы, деньги ожидаются", { exact: true })).toBeVisible();
    const current = (await (await buyer.request.get(`/api/orders/${number}?shop=test2`)).json()) as BuyerOrder;
    expect(current.returnedMinor ?? 0).toBe(0);
    expect(current.refundMinor).toBe(unit);
  } finally {
    if (number) {
      const current = (await (await buyer.request.get(`/api/orders/${number}?shop=test2`)).json()) as BuyerOrder;
      if (current.canCancel)
        await buyer.request.post(`/api/orders/${number}/cancel?shop=test2`, {
          data: { expectedVersion: current.version },
          headers: { "Idempotency-Key": crypto.randomUUID() },
        });
    }
    if (originalMinimum !== undefined) await minimum(originalMinimum);
    await seller.request.post(setup, { data: "restore" });
    await Promise.all([buyer.close(), seller.close()]);
  }
}
