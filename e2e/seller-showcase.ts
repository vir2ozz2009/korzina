import assert from "node:assert/strict";
import { type Browser, expect, type Page } from "@playwright/test";

import { verifyShowcaseBoundaries } from "./showcase-boundaries.ts";

type Effect = { kind: string; target: string; outcome: string };
const key = "korzina:showcase:seller:example";
async function snapshot(page: Page) {
  return page.evaluate(
    (storageKey) =>
      JSON.parse(localStorage.getItem(storageKey) ?? "null") as {
        generation: string;
        startedAt: number;
        products: { name: string; variants: { priceMinor: number; stock: number }[] }[];
        orders: { stage: string; totalMinor: number; packed: string[] }[];
        offers: { id: string; orders: number; status: string; terms: { name: string } }[];
      },
    key,
  );
}
async function audit(page: Page) {
  const missing = await page.evaluate(() =>
    (window as unknown as { showcaseEffects: Effect[] }).showcaseEffects.filter((e) => e.outcome === "missing"),
  );
  assert.deepEqual(missing, [], "K12: неподменённый эффект делает штатный сценарий FAIL");
}
export async function verifySellerShowcase(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const page = await context.newPage();
  const sent: string[] = [],
    errors: string[] = [];
  context.on("request", (request) => {
    const url = new URL(request.url());
    const html = request.resourceType() === "document" && /^\/showcase\/seller(?:\/|$)/u.test(url.pathname);
    const asset =
      !url.search &&
      (/^\/assets\/[\w-]+\.(?:js|css|woff2)$/u.test(url.pathname) ||
        /^\/assets\/catalog\/(?:milk-17d18e5d1f46|curd-712a7cd13044|croissant-dff64e026710)-400\.webp$/u.test(
          url.pathname,
        ) ||
        url.pathname === "/brand/korzina.svg");
    if (url.origin !== new URL(baseURL).origin || (!html && !asset)) sent.push(request.url());
  });
  context.on("page", (p) => p.on("pageerror", (error) => errors.push(error.message)));
  page.on("pageerror", (error) => errors.push(error.message));
  const go = async (path: string) => {
    if (await page.locator('[aria-label="Демонстрация кабинета"]').count()) await audit(page);
    await page.goto(`${baseURL}/showcase/seller${path}`);
    await expect(page.getByRole("region", { name: "Демонстрация кабинета" })).toBeVisible();
  };
  try {
    await go("?shop=foreign&store=foreign&viewer=team&telegram=1");
    await expect(page.getByRole("heading", { name: "Главная", exact: true })).toBeVisible();
    await expect(page.getByText("Попробуйте кабинет — изменения видны только вам", { exact: true })).toBeVisible();
    assert.equal(new URL(page.url()).search, "");
    const initial = await snapshot(page);
    for (const name of [/Просроченные:/u, /Решить по оплате:/u, /Вернуть деньги:/u, /Долги клиентов/u])
      await expect(page.getByRole("button", { name })).toBeVisible();
    await page.getByRole("button", { name: /Просроченные:/u }).click();
    await expect(page.getByRole("button", { name: "Открыть заказ №105", exact: true })).toBeVisible();
    await go("");
    await page.getByRole("button", { name: /Решить по оплате:/u }).click();
    await page.getByRole("button", { name: "Открыть заказ №106", exact: true }).click();
    await expect(page.getByRole("button", { name: "Записать оплату", exact: true })).toBeVisible();
    await go("/orders/107");
    await expect(page.getByRole("button", { name: "Вернул", exact: true })).toBeVisible();
    await go("/orders");
    await expect(page.getByRole("button", { name: "Открыть заказ №108", exact: true })).toContainText("к 12:00");
    await go("");
    await page
      .getByRole("navigation", { name: "Кабинет продавца" })
      .getByRole("button", { name: /Заказы/u })
      .click();
    await expect(page).toHaveURL(/\/showcase\/seller\/orders/u);
    await go("/orders/101");
    await page.getByRole("button", { name: "Принять", exact: true }).click();
    await expect.poll(async () => (await snapshot(page)).orders[0].stage).toBe("accepted");
    await page.getByRole("button", { name: "Отметить всё собранным", exact: true }).click();
    await expect.poll(async () => (await snapshot(page)).orders[0].packed.length).toBe(1);
    await page.getByRole("button", { name: "Сборка завершена", exact: true }).click();
    await expect.poll(async () => (await snapshot(page)).orders[0].stage).toBe("ready");
    await go("/workday/packing");
    await expect(page.getByRole("heading", { name: "Список сборки", exact: true })).toBeVisible();
    await expect(page.getByText("№102 · Борис", { exact: true })).toBeVisible();
    await go("/products/milk");
    await page.getByRole("textbox", { name: "Цена", exact: true }).fill("135,00");
    await page.getByRole("textbox", { name: "Остаток", exact: true }).fill("7");
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect.poll(async () => (await snapshot(page)).products[0].variants[0].priceMinor).toBe(13500);
    await expect(page).toHaveURL(/\/showcase\/seller\/products$/u);
    assert.equal((await snapshot(page)).orders[0].totalMinor, 24000);
    await go("/products/milk");
    await expect(page.getByRole("textbox", { name: "Цена", exact: true })).toHaveValue("135,00");
    await page.reload();
    await expect(page.getByRole("textbox", { name: "Остаток", exact: true })).toHaveValue("7");
    await go("/promotions/offer-2");
    await page.getByRole("button", { name: "Включить", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Включить", exact: true }).click();
    await expect.poll(async () => (await snapshot(page)).offers[1].status).toBe("active");
    await go("/promotions");
    await page.getByRole("button", { name: "Добавить акцию", exact: true }).click();
    await page.getByRole("button", { name: "Включить", exact: true }).first().click();
    await page.getByRole("button", { name: "Проверить и опубликовать", exact: true }).click();
    await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
    await expect.poll(async () => (await snapshot(page)).offers.length).toBe(3);
    assert((await snapshot(page)).offers.every((o) => !o.orders));
    await go("/promotions/offer-1");
    await page.getByRole("button", { name: /^Как увидит покупатель/u }).click();
    await expect(page.getByText("Молоко", { exact: true }).first()).toBeVisible();
    for (const path of [
      "/cashback",
      "/favorite-product",
      "/regular-orders",
      "/referrals",
      "/unknown",
      "/products/missing",
      "/orders/999",
    ]) {
      await go(path);
      await expect(page.getByText("Недоступно в демонстрации", { exact: true }).first()).toBeVisible();
      await expect(page.getByRole("button", { name: "На главную", exact: true })).toBeVisible();
    }
    const second = await context.newPage();
    await second.goto(`${baseURL}/showcase/seller/products/milk`);
    await expect(second.getByRole("textbox", { name: "Цена", exact: true })).toHaveValue("135,00");
    await second.getByRole("textbox", { name: "Цена", exact: true }).fill("140,00");
    await second.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect.poll(async () => (await snapshot(second)).products[0].variants[0].priceMinor).toBe(14000);
    await expect(second).toHaveURL(/\/showcase\/seller\/products$/u);
    await go("/products/milk");
    await page.getByRole("textbox", { name: "Цена", exact: true }).fill("145,00");
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect.poll(async () => (await snapshot(page)).products[0].variants[0].priceMinor).toBe(14500);
    await expect(page).toHaveURL(/\/showcase\/seller\/products$/u);
    await go("/products/milk");
    await page.getByRole("textbox", { name: "Цена", exact: true }).fill("150,00");
    await second.getByRole("button", { name: "Начать заново", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Главная", exact: true })).toBeVisible();
    assert.notEqual((await snapshot(page)).generation, initial.generation);
    assert.equal((await snapshot(page)).products[0].variants[0].priceMinor, 12000);
    await audit(second);
    await second.close();
    // Different profile starts from the neutral version. Closing a page keeps the trial.
    const other = await browser.newContext();
    const independent = await other.newPage();
    await independent.goto(`${baseURL}/showcase/seller/products/milk`);
    await expect(independent.getByRole("textbox", { name: "Цена", exact: true })).toHaveValue("120,00");
    await other.close();
    await audit(page);
    assert.deepEqual(sent, [], "Showcase sent non-static traffic");
    assert.deepEqual(errors, [], "Showcase runtime errors");
    console.log(
      "SELLER-SHOWCASE: UI orders/packing/products/offers/example, navigation, storage and tabs; missing effects 0; API traffic 0",
    );
  } finally {
    await context.close();
  }
  await verifyShowcaseBoundaries(browser, baseURL);
  await verifyShowcaseReturn(browser, baseURL);
}

export async function verifyShowcaseReturn(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const page = await context.newPage();
  const second = await context.newPage();
  const product = `${baseURL}/showcase/seller/products/milk`;
  const price = (tab: Page) => tab.getByRole("textbox", { name: "Цена", exact: true });
  const stock = (tab: Page) => tab.getByRole("textbox", { name: "Остаток", exact: true });
  try {
    await page.goto(product);
    await price(page).fill("135,00");
    await stock(page).fill("7");
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page).toHaveURL(/\/products$/u);
    await page.goto(product);
    await expect(price(page)).toHaveValue("135,00");
    await second.goto(product);
    await price(second).fill("136,00");
    await stock(second).fill("8");
    await second.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(second).toHaveURL(/\/products$/u);
    await page.bringToFront();
    await expect(price(page)).toHaveValue("136,00");
    await expect(stock(page)).toHaveValue("8");
    // A remote save must not erase an unfinished local draft.
    await price(page).fill("137,00");
    await second.goto(product);
    await price(second).fill("138,00");
    await second.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(second).toHaveURL(/\/products$/u);
    await page.bringToFront();
    await expect(price(page)).toHaveValue("137,00");
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page).toHaveURL(/\/products$/u);
    const saved = await snapshot(page);
    await page.goto(`${baseURL}/showcase/seller/cashback`);
    await expect(page.getByText("Недоступно в демонстрации", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "На главную", exact: true }).click();
    await expect(page).toHaveURL(`${baseURL}/showcase/seller`);
    await expect(page.getByRole("heading", { name: "Главная", exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Вернуть деньги:/u }).click();
    await expect(page.getByRole("button", { name: "На главную", exact: true })).toBeVisible();
    await page
      .getByRole("navigation", { name: "Кабинет продавца" })
      .getByRole("button", { name: /Заказы/u })
      .click();
    await expect(page).toHaveURL(/\/showcase\/seller\/orders$/u);
    await expect(page.getByRole("button", { name: "Открыть заказ №101", exact: true })).toBeVisible();
    assert.deepEqual(await snapshot(page), saved, "Navigation preserves the trial");
    await expect(page.getByRole("button", { name: "Открыть заказ №102", exact: true }).locator("..")).toContainText(
      "доставка",
    );
    await page.getByRole("button", { name: "Фильтры", exact: true }).click();
    await page.getByRole("radio", { name: "Доставка", exact: true }).check();
    await page.getByRole("button", { name: "Применить", exact: true }).click();
    await expect(page.getByRole("button", { name: "Открыть заказ №101", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Открыть заказ №103", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Ждёт курьера", exact: true })).toBeVisible();
    await expect(page.getByText("Учебная улица, 10, кв. 5", { exact: true })).toBeVisible();
    await page.goto(`${baseURL}/showcase/seller/orders/102`);
    await page.getByRole("button", { name: "Отметить всё собранным", exact: true }).click();
    await page.getByRole("button", { name: "Сборка завершена", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Ждёт курьера", exact: true })).toBeVisible();
    await audit(page);
    console.log(
      "SELLER-SHOWCASE return: clean form refresh, dirty draft preserved, unavailable → home/orders, trial preserved, delivery filter/address/stage",
    );
  } finally {
    await context.close();
  }
}
