import { setTimeout as delay } from "node:timers/promises";
import type { StorefrontReceiving } from "../src/shared/contracts/receiving-time";
import { checkDeliveryDraft, checkTextDelivery } from "./address-regressions";
import { verifyBuyerOrderReload, verifyFavoriteCart, verifyOrderCancellation, verifySavedAddress } from "./after-order";
import { checkCheckoutRecovery } from "./checkout-recovery";
import { freshPage } from "./fresh-page";
import { captureBuyerMoneyPreview } from "./order-money";
import { verifyPaymentHelp } from "./payment-help";
import { chooseDeliveryAddress } from "./purchase-address";
import { checkChangedReceivingTime, checkClosedReceivingDay } from "./receiving-recheck";
import { verifySellerOrders } from "./seller-orders";
import { expect, type Page, test } from "./test";

async function keyboardViewport(page: Page, open: boolean) {
  await page.evaluate((open) => {
    const viewport = window.visualViewport;
    if (!viewport) throw new Error("VisualViewport is unavailable");
    for (const [property, value] of [
      ["height", 412],
      ["offsetTop", 32],
    ] as const) {
      if (open) Object.defineProperty(viewport, property, { configurable: true, value });
      else Reflect.deleteProperty(viewport, property);
    }
    viewport.dispatchEvent(new Event("resize"));
  }, open);
}

test("B10: товар, доставка и заказ наличными", async ({ page, browser, baseURL }) => {
  const host = baseURL && new URL(baseURL).hostname;
  const local = host === "127.0.0.1";
  let rateWindowEnds: number | undefined;
  test.setTimeout(local ? 145_000 : 105_000);
  await test.step("Блок 9 · 04: сохранённый заказ подтверждается при потере первого ответа", () =>
    freshPage(browser, baseURL, checkCheckoutRecovery));
  page.setDefaultTimeout(12_000);
  if (local && baseURL)
    await test.step("BL-15: Куда угодно принимает точку и ручной адрес", () => checkTextDelivery(browser, baseURL));
  if (!local) {
    const response = await page.request.get("/api/receiving/next?shop=test2");
    if (host === "demo.korzina.app") rateWindowEnds = Date.now() + 60_000;
    if (response.ok()) {
      const { methods, banners }: StorefrontReceiving = await response.json();
      if (!methods.length && banners.length) {
        await page.goto("/?shop=test2");
        await expect(page.getByRole("status").filter({ hasText: banners[0].text })).toBeVisible();
        const annotations = test.info().annotations;
        annotations.push({
          type: "demo",
          description: "Оба способа получения на паузе. Проверена плашка. Заказ проверяется локально.",
        });
        return;
      }
    }
  }
  rateWindowEnds ??= Date.now() + 60_000;
  await page.goto("/p/product-17?shop=test2&variant=sku-20");
  const cartWrite = () =>
    page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/cart" && response.request().method() === "POST",
    );
  let saved = cartWrite();
  await page.getByRole("button", { name: "Добавить в корзину", exact: true }).click();
  expect((await saved).ok()).toBe(true);
  for (let quantity = 2; quantity <= 3; quantity++) {
    saved = cartWrite();
    await page.getByRole("button", { name: "Добавить одну штуку", exact: true }).click();
    expect((await saved).ok()).toBe(true);
  }
  await page.screenshot({ path: "test-results/purchase-product-390.png", animations: "disabled" });
  const cart = page.getByRole("button", { name: /^Корзина/ });
  await cart.click();
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(page).toHaveURL(/\/p\/product-17.*shop=test2/);
  await cart.click();
  await page.getByRole("button", { name: /^К оформлению/ }).click();
  await expect(page.getByRole("heading", { name: "Оформление", exact: true })).toBeVisible();
  await chooseDeliveryAddress(page);
  const onMap = false;
  await test.step("BL-14: после самовывоза возвращается введённый адрес", () => checkDeliveryDraft(page));
  await checkClosedReceivingDay(page, async () => {
    await expect(page.getByRole("button", { name: /Куда привезти.*28 Lê Lợi/ })).toBeVisible();
  });
  const chooseTime = async () => {
    const slots = page.locator(".c34-time .c34-choices button:enabled");
    await expect(slots.first()).toBeVisible();
    const written = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/receiving/time" && response.request().method() === "POST",
    );
    await slots.first().click();
    const response = await written;
    expect(response.ok(), await response.text()).toBe(true);
    await expect(slots.first()).toHaveAttribute("aria-pressed", "true");
  };
  await chooseTime();
  await page.getByRole("button", { name: /^Наличные(?: при получении)?$/u }).click();
  await page.getByRole("button", { name: "У меня нет Telegram" }).click();
  const phone = page.getByRole("textbox", { name: /Номер телефона/ });
  await expect(phone).toHaveValue(/^\+84\s*$/);
  await phone.fill("+84912345678");
  await keyboardViewport(page, true);
  await expect(phone).toBeVisible();
  await keyboardViewport(page, false);
  await expect(page.getByRole("checkbox", { name: "Это мой номер телефона" })).toHaveCount(0);
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(phone).toHaveCount(0);
  // Saving contact refreshes receiving; establish the saved-slot precondition afterwards.
  await chooseTime();
  await checkChangedReceivingTime(page);
  // Renew before the reload: its receiving/cart refresh can already reach 120.
  // Keep the existing single wait, rate limit and every purchase assertion.
  // R5 opens profile/orders after checkout; keep the existing auth window clear for that path in every environment.
  if (rateWindowEnds !== undefined) await delay(Math.max(0, rateWindowEnds - Date.now()));
  await page.reload();
  await chooseTime();
  await expect(page.getByRole("heading", { name: "Телефон", exact: true })).toBeVisible();
  await verifyPaymentHelp(page, local);
  await expect(page.getByRole("heading", { name: "Ваш заказ", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Перевод", exact: true }).click();
  await page.getByRole("button", { name: "Показать QR" }).click();
  const qr = page.getByRole("dialog", { name: "QR для перевода" });
  await expect(qr.getByRole("img", { name: "QR для перевода" })).toBeVisible();
  await qr.getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(page.getByRole("button", { name: "Прикрепить чек", exact: true })).toBeEnabled();
  await page.locator('input[type="file"][aria-label="Чек"]').setInputFiles({
    name: "demo-receipt.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7\nfixture\n"),
  });
  await expect(page.getByText("demo-receipt.pdf")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Оформить заказ/ })).toBeEnabled();
  await page.screenshot({ path: "test-results/payment-receipt-390.png", animations: "disabled" });
  await page.reload();
  await expect(page.getByText("demo-receipt.pdf")).toBeVisible();
  await expect(page.getByRole("button", { name: "Заменить чек", exact: true })).toBeEnabled();
  await page.locator('input[type="file"][aria-label="Чек"]').setInputFiles({
    name: "demo-replacement.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7\nreplacement\n"),
  });
  await expect(page.getByText("demo-replacement.pdf")).toBeVisible();
  await expect(page).toHaveURL(/checkout\/payment/);
  await page.getByRole("button", { name: /^Наличные(?: при получении)?$/u }).click();
  await page.screenshot({ path: "test-results/payment-cash-390.png", animations: "disabled" });
  const checkout = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/checkout" && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: /^Оформить заказ/ }).click();
  const response = await checkout;
  expect(response.request().postDataJSON()).toMatchObject({ payment: "cash" });
  expect(response.status()).toBe(201);
  const order: { number: number } = await response.json();
  await expect(page.getByRole("heading", { name: `Заказ №${order.number}` })).toBeVisible();
  await expect(page.getByText("Оплата наличными при получении")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: `Заказ №${order.number}` })).toBeVisible();
  await page.screenshot({ path: "test-results/purchase-done-390.png", animations: "disabled" });
  await test.step("§13.1: после открытия заказа и перезагрузки остаётся магазин test2", () =>
    verifyBuyerOrderReload(page, order.number));
  if (host?.endsWith(".workers.dev")) {
    await test.step("O5b · доплата на проверке и частичный возврат в сборке preview", () =>
      captureBuyerMoneyPreview(page, order.number));
  }
  await page.goto("/?shop=test2");
  await expect(page).toHaveURL(/\/\?shop=test2$/);
  await verifyOrderCancellation(page, order.number);
  await verifyFavoriteCart(page);
  await test.step("BL-1: сохранённый адрес сразу подставляется в корзину", () => verifySavedAddress(page, onMap));
  if (local && baseURL) await verifySellerOrders(browser, baseURL);
});
