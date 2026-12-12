import type { CashbackProgram } from "../src/shared/contracts/cashback";
import { expect, type Page, test } from "./test";

async function capture(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: `test-results/cashback-seller-evidence/${name}-390.png`,
    fullPage: false,
    animations: "disabled",
  });
}
async function fixture(page: Page) {
  const shop = {
    id: "fixture",
    slug: "test2",
    name: "Учебный магазин",
    role: "owner",
    status: "active",
    promotions: true,
    permissions: [],
    timeZone: "UTC",
  };
  let program: CashbackProgram = { revision: 0, status: "draft", draft: null, published: null };
  let dropResponse = false;
  const commands = new Map<string, CashbackProgram>();
  const seenKeys: string[] = [];
  await page.route(/\/api\/seller\/cabinet(?:\?|$)/u, (route) =>
    route.fulfill({ json: { telegramId: "fixture", current: shop, shops: [shop] } }),
  );
  await page.route(/\/api\/seller\/promotions(?:\?|$)/u, (route) =>
    route.fulfill({ json: { offers: [], prices: [], currency: "RUB", nextOffset: null } }),
  );
  await page.route(/\/api\/seller\/cashback(?:\?|$)/u, async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: program });
    const key = route.request().headers()["idempotency-key"];
    seenKeys.push(key);
    if (commands.has(key)) return route.fulfill({ json: commands.get(key) });
    const input = route.request().postDataJSON();
    expect(input.expectedRevision).toBe(program.revision);
    program = { ...program, revision: program.revision + 1 };
    if (input.action === "save") program.draft = input.terms;
    if (input.action === "publish") {
      program.published = input.terms;
      program.draft = null;
      program.status = "active";
      program.publishedRevision = program.revision;
    }
    if (input.action === "pause" || input.action === "resume") {
      program.status = input.action === "pause" ? "paused" : "active";
      program.publishedRevision = program.revision;
    }
    commands.set(key, structuredClone(program));
    if (dropResponse) {
      dropResponse = false;
      return route.abort("failed");
    }
    return route.fulfill({ json: program });
  });
  await page.route(/\/api\/seller\/cashback\/example(?:\?|$)/u, (route) => {
    const input = route.request().postDataJSON();
    const spending = input.selection.mode === "spend";
    const maximumMinor = Math.min(30000, input.availableMinor);
    const spendMinor = spending ? Math.min(maximumMinor, input.selection.amountMinor ?? maximumMinor) : 0;
    const lines = [
      {
        image: null,
        variantId: "bread",
        productId: "bread",
        name: "Хлеб",
        unit: "шт.",
        quantity: 1,
        priceMinor: 50000,
        oldPriceMinor: 70000,
        stock: 10,
        available: true,
        totalMinor: 50000,
      },
      {
        image: null,
        variantId: "goods",
        productId: "goods",
        name: "Обычные продукты",
        unit: "набор",
        quantity: 1,
        priceMinor: 100000,
        stock: 10,
        available: true,
        totalMinor: 100000,
      },
    ];
    return route.fulfill({
      json: {
        cart: { revision: 0, currency: "RUB", lines, adjustments: [], count: 2, totalMinor: 150000 },
        quote: {
          status: "active",
          programRevision: 0,
          accountRevision: 0,
          rateBps: input.terms.rateBps,
          limitBps: input.terms.limitBps,
          availableMinor: input.availableMinor,
          reservedMinor: 0,
          eligibleMinor: 150000,
          maximumMinor,
          spendMinor,
          earnMinor: spending ? 0 : 7500,
          requestedMinor: input.selection.amountMinor,
          withoutDiscounts: false,
          needsConfirmation: false,
          units: [],
        },
        catalog: lines,
        totalMinor: 150000 - spendMinor,
      },
    });
  });
  return {
    program: () => program,
    dropNext: () => {
      dropResponse = true;
    },
    seenKeys,
  };
}

test("13.2 seller: promotion entry, draft, independent example, direct publication and pause", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/seller/promotions?store=test2");
  await page.getByRole("button", { name: /Настроить кэшбэк/u }).click();
  await expect(page.getByText("Не действует · ещё не опубликован")).toBeVisible();
  await page.getByLabel("Начислять, %").fill("5");
  await page.getByLabel("Можно списать до, %").fill("20");
  await capture(page, "settings-draft");
  await page.getByRole("button", { name: "Сохранить черновик" }).click();
  await expect(page.getByText("Черновик сохранён. Кэшбэк ещё не действует.")).toBeVisible();
  await page.getByRole("button", { name: "Проверить на примере" }).click();
  await expect(page.getByRole("heading", { name: "Ваш заказ" })).toBeVisible();
  await capture(page, "example-earn");
  await page.getByText("Данные примера · вне интерфейса покупателя").click();
  await page.getByLabel("Условный баланс").fill("350");
  await page.getByText("Данные примера · вне интерфейса покупателя").click();
  await page.getByRole("switch", { name: /Списать 300/u }).check();
  await expect(page.getByText("На товары после скидок", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /вариант с кэшбэком/u })).toHaveCount(0);
  await expect(page.getByText("При списании кэшбэк не начисляется")).toBeVisible();
  await capture(page, "example-spend");
  await page.getByRole("button", { name: "Изменить сумму" }).click();
  await expect(page.getByRole("dialog", { name: "Изменить сумму" })).toBeVisible();
  await page.getByLabel("Списать кэшбэк").fill("100");
  await page
    .getByRole("dialog", { name: "Изменить сумму" })
    .getByRole("button", { name: "Применить", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeHidden();
  const cashback = page.getByRole("region", { name: "Кэшбэк", exact: true });
  const spending = cashback.getByRole("switch");
  await expect(spending).toHaveAccessibleName("Списать 100 ₽");
  await expect(spending).toBeChecked();
  await expect(page.getByText("1 400 ₽", { exact: true })).toBeVisible();
  await spending.uncheck();
  await expect(spending).not.toBeChecked();
  await expect(cashback.getByText("Начислим 75 ₽", { exact: true })).toBeVisible();
  await expect(cashback.getByText("При списании кэшбэк не начисляется")).toHaveCount(0);
  await expect(cashback.getByRole("button", { name: "Изменить сумму" })).toHaveCount(0);
  await expect(page.getByText("1 400 ₽", { exact: true })).toHaveCount(0);
  await expect(page.getByText("1 500 ₽", { exact: true })).toHaveCount(2);
  await expect(page.getByText("Хлеб · 1 шт.", { exact: true })).toBeVisible();
  await expect(page.getByText("По акции · было 700 ₽", { exact: true })).toBeVisible();
  await spending.check();
  await expect(spending).toHaveAccessibleName("Списать 300 ₽");
  await expect(cashback.getByText("При списании кэшбэк не начисляется")).toBeVisible();
  await page.getByRole("button", { name: "Вернуться к условиям" }).click();
  await expect(page.getByLabel("Начислять, %")).toHaveValue("5");
  await page.getByRole("button", { name: "Проверить на примере" }).click();
  await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
  await expect(page.getByText("Программа опубликована")).toBeVisible();
  expect(state.program().published).toEqual({ rateBps: 500, limitBps: 2000 });
  await capture(page, "settings-active");
  await page.getByLabel("Начислять, %").fill("6");
  await page.getByRole("button", { name: "Сохранить черновик" }).click();
  await expect(page.getByText(/Изменения ещё не опубликованы/u)).toBeVisible();
  await expect(page.getByText(/Опубликовано: 5%/u)).toBeVisible();
  await page.getByRole("button", { name: "Приостановить программу" }).click();
  await capture(page, "pause-confirmation");
  await page.getByRole("button", { name: "Приостановить", exact: true }).click();
  await expect(page.getByText("На паузе · кэшбэк покупателей сохранён")).toBeVisible();
  await capture(page, "settings-paused");
});

test("13.2 seller: unknown publication result survives reload and replays the identical key", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/seller/cashback?store=test2");
  await page.getByLabel("Начислять, %").fill("5");
  await page.getByLabel("Можно списать до, %").fill("20");
  await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
  state.dropNext();
  await page.getByRole("dialog").getByRole("button", { name: "Опубликовать", exact: true }).click();
  await page.getByRole("dialog").getByLabel("Закрыть").click();
  await expect(page.getByRole("button", { name: "Проверить результат" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Проверить результат" }).click();
  await expect(page.getByText("Программа опубликована")).toBeVisible();
  expect(state.seenKeys).toHaveLength(2);
  expect(state.seenKeys[0]).toBe(state.seenKeys[1]);
  expect(state.program().revision).toBe(1);
});
