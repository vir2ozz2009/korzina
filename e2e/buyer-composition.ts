import { type Browser, expect } from "@playwright/test";
import type { BuyerOrder } from "../src/shared/contracts/buyer-order";
import type { SellerOrder } from "../src/shared/contracts/seller-order";
import { formatMinor } from "../src/shared/money";
import { placePickup } from "./seller-orders";

export async function checkBuyerComposition(browser: Browser, baseURL: string) {
  const buyer = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: { "CF-Connecting-IP": "192.0.2.151" },
  });
  const seller = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: { "CF-Connecting-IP": "192.0.2.152" },
  });
  const setup = "/__e2e/test2/workday";
  let number: number | undefined;
  try {
    expect((await buyer.request.get("/api/shop?shop=test2")).ok()).toBe(true);
    expect((await buyer.request.post("/__e2e/test2/buyer")).status()).toBe(204);
    expect((await seller.request.post("/__e2e/test2/seller")).status()).toBe(204);
    expect((await seller.request.post(setup, { data: "setup" })).status()).toBe(204);
    const original = await placePickup(buyer.request, false);
    number = original.number;
    const buyerPath = `/api/orders/${number}?shop=test2`;
    const sellerPath = `/api/seller/orders/${number}`;
    const readBuyer = async (): Promise<BuyerOrder> => (await buyer.request.get(buyerPath)).json();
    const readSeller = async (): Promise<SellerOrder> => (await seller.request.get(`${sellerPath}?store=test2`)).json();
    const step = async (data: object) => {
      const current = await readSeller();
      const response = await seller.request.post(`${sellerPath}/transition?store=test2`, {
        data: { ...data, expectedRevision: current.revision },
        headers: { "Idempotency-Key": crypto.randomUUID() },
      });
      expect(response.ok(), await response.text()).toBe(true);
    };
    await step({ action: "accept" });
    await step({ action: "recordPayment", method: "cash", amountMinor: original.totalMinor });
    const page = await buyer.newPage();
    const cabinet = await seller.newPage();
    await page.addInitScript(() => localStorage.setItem("korzina:korzina-demo-test2:buyer", "1"));
    await Promise.all([
      page.goto(`/orders/${number}?shop=test2`),
      cabinet.goto(`/seller/orders/${number}?store=test2&shop=test2`),
    ]);
    await page.getByRole("button", { name: "Изменить", exact: true }).click();
    await expect(page.getByRole("button", { name: "Сохранить изменения", exact: true })).toBeDisabled();
    await expect(page.getByText("Чтобы убрать всё, отмените заказ", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Увеличить количество", exact: true }).click();
    const unit = original.lines[0].priceMinor;
    await expect(
      page.getByRole("button", { name: `Сохранить · доплатить ${formatMinor(unit, original.currency)}`, exact: true }),
    ).toBeEnabled();
    await page.getByRole("button", { name: "Уменьшить количество", exact: true }).click();
    await expect(page.getByRole("button", { name: "Сохранить изменения", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Добавить товары", exact: true }).click();
    await page.evaluate(() => window.history.back());
    await expect(page.getByRole("heading", { name: "Изменить заказ", exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: "Добавить товары", exact: true }).click();
    await page.getByRole("searchbox").fill(original.lines[0].name);
    const tile = page.locator("article").filter({ hasText: original.lines[0].name }).first();
    await tile.getByRole("button", { name: /В заказе .*изменить количество/ }).click();
    await tile.getByRole("button", { name: /^Увеличить:/ }).click();
    await page.getByRole("button", { name: "К составу заказа · +1", exact: true }).click();
    await expect(page.getByText("Новые товары — по текущей цене, без скидок и баллов", { exact: true })).toHaveCount(0);
    const save = page.getByRole("button", {
      name: `Сохранить · доплатить ${formatMinor(unit, original.currency)}`,
      exact: true,
    });
    await expect(save).toBeEnabled();
    const before = await readBuyer();
    await page.route(
      `**/api/orders/${number}/edit?*`,
      async (route) => {
        const response = await route.fetch();
        expect(response.ok()).toBe(true);
        await route.abort("failed");
      },
      { times: 1 },
    );
    await save.click();
    await expect(page.getByText("Не удалось проверить, сохранились ли изменения", { exact: true })).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "Проверить", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/orders/${number}\\?`));
    expect((await readBuyer()).version).toBe(before.version + 1);
    expect((await readBuyer()).lines[0].quantity).toBe(original.lines[0].quantity + 1);
    await expect(cabinet.getByRole("heading", { name: "Изменён покупателем", exact: true })).toBeVisible();
    await expect(
      cabinet.getByText(`Было ${original.lines[0].quantity} → стало ${original.lines[0].quantity + 1}`, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByText("Отдайте при получении", { exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.goto(`/checkout/done?shop=test2&order=${number}`);
    await expect(page.getByRole("button", { name: "Изменить заказ", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Открыть заказ", exact: true }).click();
    await page.getByRole("button", { name: "Изменить", exact: true }).click();
    await page.getByRole("button", { name: "Увеличить количество", exact: true }).click();
    await page.reload();
    await expect(page.getByRole("button", { name: "Сохранить изменения", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Увеличить количество", exact: true }).click();
    await page.getByRole("button", { name: "Назад", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Уйти без сохранения?", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Остаться", exact: true }).click();
    await page.getByRole("button", { name: "Назад", exact: true }).click();
    await page.getByRole("button", { name: "Уйти без сохранения", exact: true }).click();
    await page.goto("/?shop=test2");
    const active = page.getByRole("region", { name: "Активные заказы" });
    await expect(active.getByRole("button", { name: "Изменить заказ", exact: true })).toHaveCount(0);
    await active.getByRole("button", { name: new RegExp(`Заказ №${number}$`, "u") }).click();
    await expect(page).toHaveURL(new RegExp(`/orders/${number}\\?`));
    await page.getByRole("button", { name: "Изменить", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Изменить заказ", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Увеличить количество", exact: true }).click();
    await step({ action: "setAllPacked", packed: true });
    await step({ action: "markReady" });
    await expect(page.getByText("Заказ уже собран, изменить его нельзя", { exact: true })).toBeVisible();
    expect((await readBuyer()).lines[0].quantity).toBe(original.lines[0].quantity + 1);
  } finally {
    if (number) {
      const current = (await (await buyer.request.get(`/api/orders/${number}?shop=test2`)).json()) as BuyerOrder;
      if (current.canCancel)
        await buyer.request.post(`/api/orders/${number}/cancel?shop=test2`, {
          data: { expectedVersion: current.version },
          headers: { "Idempotency-Key": crypto.randomUUID() },
        });
    }
    await seller.request.post(setup, { data: "restore" });
    await Promise.all([buyer.close(), seller.close()]);
  }
}
