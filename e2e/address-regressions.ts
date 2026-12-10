import { type Browser, expect, type Page } from "@playwright/test";
import type { SaveReceivingSettings } from "../src/shared/contracts/seller-receiving";
import { freshPage } from "./fresh-page";

const shop = "test2";
const cart = "/api/receiving?shop=test2";
const outside = { lat: 48.8566, lon: 2.3522 };
const street = "12 rue de Rivoli, Paris";

export async function checkDeliveryDraft(page: Page) {
  const before = await (await page.request.get(cart)).json();
  await page.goto("/cart?shop=test2");
  const pickup = page.getByRole("button", { name: "Самовывоз", exact: true });
  if (await pickup.isEnabled()) {
    await pickup.click();
    await expect(pickup).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(pickup).toHaveAttribute("aria-pressed", "true");
    const delivery = page.getByRole("button", { name: /^Доставка/ });
    await delivery.click();
    await expect(delivery).toHaveAttribute("aria-pressed", "true");
    const after = await (await page.request.get(cart)).json();
    expect(after.receiving).toEqual(before.receiving);
  }
  await page.getByRole("button", { name: /^К оформлению/ }).click();
  await expect(page.getByRole("button", { name: /Куда привезти.*28 Lê Lợi/ })).toBeVisible();
}

export async function checkTextDelivery(browser: Browser, baseURL: string) {
  const seller = await browser.newContext({ baseURL });
  const endpoint = `/api/seller/receiving/settings?store=${shop}`;
  try {
    expect((await seller.request.post("/__e2e/test2/seller")).ok()).toBe(true);
    const result = await seller.request.get(endpoint);
    expect(result.ok(), await result.text()).toBe(true);
    const { revision, delivery, pickup, requiredDetails, minimumMinor } = (await result.json()) as Omit<
      SaveReceivingSettings,
      "expectedRevision"
    > & { revision: number };
    const settings = { delivery, pickup, requiredDetails, minimumMinor };
    const write = async (data: SaveReceivingSettings) => {
      const response = await seller.request.put(endpoint, {
        headers: { "Idempotency-Key": crypto.randomUUID() },
        data,
      });
      expect(response.ok(), await response.text()).toBe(true);
      return (await response.json()) as { revision: number };
    };
    const changed = await write({
      ...settings,
      expectedRevision: revision,
      requiredDetails: [],
      delivery: { mode: "text", tariff: { kind: "free" }, payee: "shop" },
    });
    try {
      await freshPage(browser, baseURL, checkTextAddress);
    } finally {
      await write({ ...settings, expectedRevision: changed.revision });
    }
  } finally {
    await seller.close();
  }
}

async function checkTextAddress(page: Page) {
  await page.goto("/p/product-17?shop=test2&variant=sku-20");
  await page.getByRole("button", { name: "Добавить в корзину", exact: true }).click();
  await page.getByRole("button", { name: /^Корзина/ }).click();
  await page.goto("/checkout/payment?shop=test2");
  await page.getByRole("button", { name: /^Куда привезти/ }).click();
  await page.getByRole("searchbox").fill(street);
  await page.getByRole("button", { name: "Сохранить как написано", exact: true }).click();
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const receiving = await page.request.get(cart);
  expect(await receiving.json()).toMatchObject({
    receiving: { address: street },
    availability: { available: true, feeMinor: 0 },
  });
  const checked = await page.request.post("/api/receiving/check?shop=test2", {
    data: { mode: "delivery", address: street, point: outside },
  });
  expect(await checked.json()).toMatchObject({ available: true, feeMinor: 0 });
}
