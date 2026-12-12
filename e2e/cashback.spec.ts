import { cashbackFixture } from "./cashback-fixture";
import { expect, test } from "./test";

test("B1-CB-01 buyer spends and edits after discounts without removing them", async ({ page }, testInfo) => {
  const fixture = await cashbackFixture(page);
  await page.goto("/cart?shop=test2");
  const cashback = page.getByRole("region", { name: "Кэшбэк", exact: true });
  await expect(cashback.getByRole("switch", { name: /Списать 300/u })).not.toBeChecked();
  const accrual = page.getByRole("region", { name: "Кэшбэк заказа" });
  await expect(accrual.getByText(/Кэшбэк за заказ \+75/u)).toBeVisible();
  await cashback.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.screenshot({ path: ".artifacts/cashback-buyer/cart-off-390.png", animations: "disabled" });
  await cashback.getByRole("switch").click();
  await expect(accrual).toHaveCount(0);
  await expect(page.getByRole("button", { name: /К оформлению · 1\s?200/u })).toBeVisible();
  await cashback.getByRole("button", { name: "Изменить сумму" }).click();
  await page.getByRole("textbox", { name: "Списать кэшбэк" }).fill("125,50");
  await page.screenshot({ path: ".artifacts/cashback-buyer/amount-sheet-390.png", animations: "disabled" });
  await page.getByRole("button", { name: "Применить" }).click();
  await expect(cashback.getByRole("switch", { name: /Списать 125,50/u })).toBeChecked();
  await page.reload();
  await expect(cashback.getByRole("switch", { name: /Списать 125,50/u })).toBeChecked();
  await cashback.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const onPath = ".artifacts/cashback-buyer/cart-on-390.png";
  await page.screenshot({ path: onPath, animations: "disabled" });
  await testInfo.attach("cashback-cart-on-390", { path: onPath, contentType: "image/png" });
  fixture.discount();
  await page.reload();
  await expect(cashback.getByRole("switch")).toBeEnabled();
  await expect(page.getByRole("button", { name: "Посмотреть вариант с кэшбэком" })).toHaveCount(0);
  await cashback.getByRole("switch").click();
  await expect(cashback.getByRole("switch", { name: /Списать 270/u })).toBeChecked();
  expect(fixture.commands.at(-1)).toMatchObject({
    cashback: { mode: "spend", amountMinor: null, withoutDiscounts: false },
  });
  await expect(page.getByText("Скидка на все товары", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /К оформлению · 1\s?080/u })).toBeVisible();
  await cashback.getByRole("switch").click();
  await expect(cashback.getByRole("switch")).not.toBeChecked();
  expect(fixture.commands.at(-1)).toMatchObject({ cashback: { mode: "earn", withoutDiscounts: false } });
  await expect(page.getByRole("button", { name: /К оформлению · 1\s?350/u })).toBeVisible();
  fixture.pause();
  await page.reload();
  await expect(page.getByRole("button", { name: /К оформлению/u })).toBeEnabled();
  await expect(cashback.getByRole("button", { name: "Принять расчёт без кэшбэка" })).toHaveCount(0);
  expect(fixture.commands.at(-1)).toMatchObject({ cashback: { mode: "earn", withoutDiscounts: false } });
});

test("13.2 profile history paginates and returns from the buyer's order to the same position", async ({ page }) => {
  await cashbackFixture(page);
  await page.goto("/profile?shop=test2");
  await page.getByRole("button", { name: /Кэшбэк/u }).click();
  await expect(page.getByText("В заказах зарезервировано", { exact: true })).toBeVisible();
  await expect(page.getByText("Кэшбэк не сгорает и действует только в этом магазине.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Начислено за заказ/u })).toHaveCount(10);
  await page.getByRole("button", { name: "Показать ещё" }).click();
  await expect(page.getByRole("button", { name: /Начислено за заказ/u })).toHaveCount(12);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ".artifacts/cashback-buyer/history-390.png", animations: "disabled" });
  await page
    .getByRole("button", { name: /Начислено за заказ/u })
    .last()
    .scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await page
    .getByRole("button", { name: /Начислено за заказ/u })
    .last()
    .click();
  await expect(page.getByRole("heading", { name: /Заказ №/u })).toBeVisible();
  await expect(page.getByRole("region", { name: "Кэшбэк заказа" }).getByText(/Кэшбэк начислен 75/u)).toBeVisible();
  await page.screenshot({ path: ".artifacts/cashback-buyer/order-390.png", animations: "disabled", fullPage: true });
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(page.getByRole("button", { name: /Начислено за заказ/u })).toHaveCount(12);
  await expect.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(20);
});
