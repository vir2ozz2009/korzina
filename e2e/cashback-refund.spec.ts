import { expect, test } from "@playwright/test";
import { cashbackRefundFixture } from "./cashback-refund-fixture";

test("13.2 seller previews both refund shares and confirms the later money payment separately", async ({ page }) => {
  const fixture = await cashbackRefundFixture(page);
  await page.goto("/seller/orders/98?store=test2");
  await page.getByRole("button", { name: "Открыть возврат", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Открыть возврат", exact: true });
  await dialog.getByRole("textbox", { name: "Сумма", exact: true }).fill("480");
  await dialog.getByRole("button", { name: "Конкретные товары" }).click();
  await dialog.getByRole("textbox", { name: "Молоко · 1 л" }).fill("480");
  await dialog.getByRole("button", { name: "Проверить возврат" }).click();
  await expect(dialog.getByText("К возврату деньгами 480 ₽")).toBeVisible();
  await expect(dialog.getByText("Кэшбэком 120 ₽")).toBeVisible();
  expect(fixture.commands).toHaveLength(0);
  expect(fixture.previews[0]).toMatchObject({
    amountMinor: 48000,
    allocations: [{ kind: "variant", variantId: "milk", amountMinor: 48000 }],
  });
  await dialog.getByRole("button", { name: "Открыть возврат", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: ".artifacts/cashback-buyer/refund-preview-390.png", animations: "disabled" });
  await dialog.getByRole("button", { name: "Открыть возврат", exact: true }).click();
  await expect(page.getByText("После выплаты восстановится кэшбэк 120 ₽")).toBeVisible();
  await page.getByRole("button", { name: "Вернул", exact: true }).click();
  await page.getByRole("textbox", { name: "Комментарий" }).fill("Деньги переданы покупателю");
  await page.getByRole("dialog").getByRole("button", { name: "Вернул", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: ".artifacts/cashback-buyer/refund-payout-390.png", animations: "disabled" });
  await page.getByRole("dialog").getByRole("button", { name: "Вернул", exact: true }).click();
  await expect(page.getByText("Кэшбэк восстановлен 120 ₽")).toBeVisible();
  expect(fixture.commands.map((entry) => entry.action)).toEqual(["openRefund", "markRefundReturned"]);
  await page.screenshot({
    path: ".artifacts/cashback-buyer/seller-order-refunded-390.png",
    animations: "disabled",
    fullPage: true,
  });
});

test("13.2 a bonus-only return selects original units and never creates a money payment", async ({ page }) => {
  const fixture = await cashbackRefundFixture(page, true);
  await page.goto("/seller/orders/98?store=test2");
  await expect(page.getByRole("heading", { name: "Оплата не требуется", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Записать оплату" })).toHaveCount(0);
  await page.getByRole("button", { name: "Вернуть кэшбэк", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Вернуть кэшбэк", exact: true });
  await dialog.getByRole("checkbox", { name: /Молоко · единица 1/u }).check();
  await dialog.getByRole("textbox", { name: "Причина возврата" }).fill("Возврат исходного товара");
  await expect(dialog.getByText("К возврату кэшбэком 100 ₽")).toBeVisible();
  await page.screenshot({ path: ".artifacts/cashback-buyer/bonus-return-390.png", animations: "disabled" });
  await dialog.getByRole("button", { name: "Вернуть кэшбэк", exact: true }).click();
  await expect(page.getByText("Кэшбэк восстановлен 100 ₽")).toBeVisible();
  expect(fixture.commands).toEqual([
    { action: "returnCashback", expectedRevision: 1, unitIds: ["milk:0"], comment: "Возврат исходного товара" },
  ]);
});
