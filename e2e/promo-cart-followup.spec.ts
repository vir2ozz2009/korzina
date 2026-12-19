import { exampleFixture, storefrontFixture } from "./promo-cart-fixture";
import { checkCartTopup } from "./promo-topup";
import { expect, type Page, test } from "./test";

const money = (value: number) => new RegExp(`${value.toLocaleString("ru-RU").replace(/\s/gu, "\\s")}\\s*₽`);
for (const width of [360, 390]) {
  test(`§5.3 · штатная корзина и шторка из черновика на ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const writes = await exampleFixture(page, false);
    await page.goto("/seller/promotions/proba?store=test2");
    await page.getByRole("button", { name: "Изменить условия" }).click();
    await page.getByRole("button", { name: /Проверить и (опубликовать|сохранить)/ }).click();
    await page.getByRole("button", { name: "Посмотреть, как видит покупатель" }).click();
    await expect(page.getByRole("heading", { name: "Корзина", exact: true })).toBeVisible();
    const settings = page.locator("details").filter({ hasText: "Изменить пример" });
    await expect(settings).not.toHaveAttribute("open", "");
    await expect(page.getByRole("button", { name: /^К оформлению/ })).toHaveText(money(1080));
    await page.getByRole("button", { name: /^PROBA10/ }).click();
    await page.getByRole("dialog", { name: "Промокод" }).getByRole("button", { name: "Убрать" }).click();
    await settings.locator("summary").click();
    for (const id of ["tomato", "berry"]) {
      await settings.getByRole("combobox", { name: "Фасовка" }).selectOption(id);
      await settings.getByRole("button", { name: "Добавить товар" }).click();
    }
    await settings.getByRole("spinbutton", { name: "Томаты розовые · 500 г" }).fill("1");
    await settings.getByRole("spinbutton", { name: "Клубника · 250 г" }).fill("4");
    if (await settings.evaluate((node: HTMLDetailsElement) => node.open)) await settings.locator("summary").click();
    const checkout = page.getByRole("button", { name: /^К оформлению/ });
    await expect(checkout).toHaveText(money(1200));
    await expect(checkout).toBeDisabled();
    await page.screenshot({ animations: "disabled", path: test.info().outputPath(`preview-before-${width}.png`) });
    await page.getByRole("button", { name: "Промокод", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Промокод" });
    const input = sheet.getByRole("textbox", { name: "Промокод" });
    await expect(input).toHaveValue("");
    await page.screenshot({ animations: "disabled", path: test.info().outputPath(`preview-sheet-${width}.png`) });
    await input.fill("WRONG");
    await sheet.getByRole("button", { name: "Применить" }).click();
    await expect(sheet.getByText("Код не найден")).toBeVisible();
    await input.fill("PROBA10");
    await sheet.getByRole("button", { name: "Применить" }).click();
    await expect(checkout).toHaveText(money(1080));
    await expect(page.getByText(money(72), { exact: false }).first()).toBeVisible();
    await page.screenshot({ animations: "disabled", path: test.info().outputPath(`preview-applied-${width}.png`) });
    const berry = page.getByRole("listitem").filter({ hasText: "Клубника" });
    for (let i = 0; i < 3; i++) await berry.getByRole("button", { name: "Уменьшить количество" }).click();
    await expect(checkout).toHaveText(money(360));
    for (let i = 0; i < 3; i++) await berry.getByRole("button", { name: "Увеличить количество" }).click();
    await expect(checkout).toHaveText(money(1080));
    await page.getByRole("button", { name: /^PROBA10/ }).click();
    await sheet.getByRole("button", { name: "Убрать" }).click();
    await expect(checkout).toHaveText(money(1200));
    await expect(checkout).toBeDisabled();
    await page.getByRole("button", { name: "Назад", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Перед запуском" })).toBeVisible();
    await page.getByRole("button", { name: "Изменить условия" }).click();
    await page.getByRole("button", { name: "Изменить: Код", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Код", exact: true })).toHaveValue("PROBA10");
    expect(writes).toEqual([]);
  });
}
async function openExample(page: Page, confirmed: boolean) {
  await page.goto("/seller/promotions/proba?store=test2");
  await page.getByRole("button", { name: "Изменить условия" }).click();
  await page.getByRole("button", { name: /Проверить и (опубликовать|сохранить)/ }).click();
  await page.getByRole("button", { name: "Посмотреть, как видит покупатель" }).click();
  const settings = page.locator("details").filter({ hasText: "Изменить пример" });
  await expect(page.getByRole("button", { name: /^К оформлению/ })).toHaveText(money(1080));
  await page.getByRole("button", { name: /^PROBA10/ }).click();
  await page.getByRole("dialog", { name: "Промокод" }).getByRole("button", { name: "Убрать" }).click();
  await settings.locator("summary").click();
  if (!confirmed) await settings.getByText("Подтверждённый покупатель").click();
  await settings.locator("summary").click();
  await expect(page.getByRole("heading", { name: "Корзина", exact: true })).toBeVisible();
}

const totals = (page: Page) => page.locator(".r1-totals").getByText("К оплате", { exact: true }).locator("..");
const signIn = (page: Page) =>
  page
    .getByRole("region", { name: "Вход в магазин", exact: true })
    .getByRole("button", { name: "Войти через Telegram", exact: true });
const publicRow = (page: Page) => page.getByRole("button", { name: /Доступные акции|Ваши промокоды:/ });
const promoSheet = (page: Page) => page.getByRole("dialog", { name: "Промокод" });

for (const width of [360, 390]) {
  // All business combinations at 390; one representative guest/public layout at 360.
  for (const confirmed of width === 390 ? [false, true] : [false]) {
    for (const shown of width === 390 ? [false, true] : [true]) {
      const key = `${width}-${confirmed ? "confirmed" : "guest"}-${shown ? "public" : "hidden"}`;
      test(`§5.3 · паритет настоящей корзины и примера ${key}`, async ({ browser, baseURL }) => {
        const options = { baseURL, viewport: { width, height: 844 } };
        const buyer = await browser.newPage(options);
        const example = await browser.newPage(options);
        try {
          await storefrontFixture(buyer, confirmed, shown);
          const requests = await exampleFixture(example, shown);
          await Promise.all([buyer.goto("/cart?shop=test2"), openExample(example, confirmed)]);
          const capture = (stage: string) =>
            Promise.all(
              [buyer, example].map((page, index) =>
                page.screenshot({
                  animations: "disabled",
                  path: test.info().outputPath(`${key}-${stage}-${index === 0 ? "buyer" : "example"}.png`),
                }),
              ),
            );
          for (const page of [buyer, example]) {
            await expect(signIn(page)).toHaveCount(confirmed ? 0 : 1);
            await expect(page.getByRole("button", { name: "У меня нет Telegram" })).toHaveCount(
              page === buyer && !confirmed ? 1 : 0,
            );
            await expect(publicRow(page)).toHaveCount(page === buyer && !shown ? 0 : 1);
            await expect(totals(page)).toContainText(money(1200));
            const button = page.getByRole("button", { name: /^К оформлению/ });
            await expect(button).toBeVisible();
            await expect(button).toHaveText(money(1200));
            if (page === example) await expect(button).toBeDisabled();
            else await expect(button).toBeEnabled();
          }
          await capture("before");
          if (shown) {
            for (const page of [buyer, example]) {
              await publicRow(page).click();
              const dialog = page.getByRole("dialog");
              await dialog
                .locator(".c34-offer-card,.b1-offer")
                .filter({ hasText: /Скидка к выходным|PROBA10/ })
                .getByRole("button", { name: "Условия", exact: true })
                .click();
              await expect(dialog.getByText("Промокод PROBA10")).toBeVisible();
              await expect(dialog.getByText(money(400))).toBeVisible();
            }
          } else {
            for (const page of [buyer, example]) {
              if (page === example) await page.getByRole("button", { name: "Промокод", exact: true }).click();
              await page.getByRole("textbox", { name: "Промокод" }).fill("WRONG");
              await page.getByRole("button", { name: "Применить", exact: true }).click();
              await expect(page.getByText("Код не найден")).toBeVisible();
              await expect(totals(page)).toContainText(money(1200));
            }
          }
          await capture(shown ? "terms" : "error");
          for (const page of [buyer, example]) {
            if (!shown) await page.getByRole("textbox", { name: "Промокод" }).fill("PROBA10");
            await page.getByRole("button", { name: "Применить", exact: true }).click();
            await expect(totals(page)).toContainText(money(1080));
          }
          await capture("applied");
          for (const page of [buyer, example]) {
            if (page === buyer) await page.getByRole("button", { name: "Снять промокод" }).click();
            else {
              await page.getByRole("button", { name: /^PROBA10/ }).click();
              await promoSheet(page).getByRole("button", { name: "Убрать" }).click();
            }
            await expect(totals(page)).toContainText(money(1200));
          }
          await capture("removed");
          expect(requests).toEqual([]);
        } finally {
          await Promise.all([buyer.close(), example.close()]);
        }
      });
    }
  }
}

test("CART-TOPUP: лента пересчитывает доставку и сохраняет позицию при возврате из каталога", checkCartTopup);
