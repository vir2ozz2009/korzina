import { htmlFixture } from "./favorite-product-data";
import { setup } from "./favorite-product-page";
import { expect, test } from "./test";

test("отмена выбора возвращает фокус на кнопку корзины, назначение — на состав", async ({ page }) => {
  await setup(page);
  await page.goto("/cart?shop=test2");
  const trigger = page.getByRole("button", { name: /^Любимый товар/ });
  const start = async () => {
    await trigger.click();
    await page.getByRole("dialog").getByRole("button", { name: "Выбрать товар" }).click();
    await expect(page.getByRole("searchbox")).toBeVisible();
  };
  await start();
  await page.goBack();
  await expect(trigger).toBeFocused();
  await start();
  await page
    .locator(".r5-card")
    .filter({ hasText: "Гранола с орехами" })
    .getByRole("button", { name: "Выбрать", exact: true })
    .click();
  await page.getByRole("button", { name: "Подтвердить выбор", exact: true }).click();
  await expect(page.locator("[data-favorite-return-row]").first()).toBeFocused();
});
test("истёкшая сессия покупателя и продавца даёт штатный вход, запрет не повторяется", async ({ page }) => {
  await setup(page);
  let status = 401;
  const denied = { error: { message: "Требуется вход" } };
  await page.route("**/api/favorite-product/confirmation/**", (route) => route.fulfill({ status, json: denied }));
  await page.goto("/favorite-product/choose?shop=test2&variant=g300");
  await page.getByRole("button", { name: "Войти через Telegram" }).click();
  await expect(page.getByRole("dialog").last()).toContainText("Telegram");
  await page.route(/\/api\/seller\/favorite-product(?:\?|$)/u, (route) => route.fulfill({ status, json: denied }));
  await page.route(/\/api\/seller\/cabinet\/start(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        exchange: "seller_fixture",
        expiresAt: Date.now() + 300_000,
        url: "https://t.me/KorzinaFixtureBot?start=seller_fixture",
      },
    }),
  );
  await page.route(/\/api\/seller\/cabinet\/finish(?:\?|$)/, (route) =>
    route.fulfill({ status: 202, json: { pending: true } }),
  );
  await page.goto("/seller/favorite-product?store=test2");
  await expect(page.getByRole("link", { name: "Войти через Telegram" })).toBeVisible();
  status = 403;
  await page.reload();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("link", { name: "Войти через Telegram" })).toHaveCount(0);
});
test("черновик не стирает ввод, сделанный после отправки", async ({ page }) => {
  await setup(page);
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  let saving = false;
  await page.route(/\/api\/seller\/favorite-product(?:\?|$)/u, async (route) => {
    if (route.request().method() === "POST") {
      saving = true;
      await gate;
    }
    return route.fallback();
  });
  await page.goto("/seller/favorite-product?shop=test2&store=test2&settings=1");
  const rate = page.getByLabel("Скидка, %");
  await rate.fill("21");
  await page.getByRole("button", { name: "Сохранить черновик" }).click();
  await expect.poll(() => saving).toBe(true);
  await rate.fill("25");
  release();
  await expect(page.getByText(/Черновик сохранён/u)).toBeVisible();
  await expect(rate).toHaveValue("25");
});
test("открытое подтверждение смены показывает C и обновляется на серверной границе", async ({ page }) => {
  const f = await setup(page);
  let at = 0;
  let reads = 0;
  await page.route("**/api/favorite-product/confirmation/**", (route) => {
    reads++;
    if (reads === 1) at = Date.now() + 1800;
    const value = f.route(new URL(route.request().url()), undefined) as Record<string, unknown>;
    return route.fulfill({
      json: {
        ...value,
        changeAllowedAt: at,
        refreshAt: reads === 1 ? at : null,
        reason: reads === 1 ? "change-too-early" : null,
        canConfirm: reads > 1,
      },
    });
  });
  await page.goto("/favorite-product/choose?shop=test2&variant=g300");
  await expect(page.getByText(/Можно изменить/u).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Подтвердить выбор", exact: true })).toBeEnabled({ timeout: 6500 });
});
test("выход из кабинета и обычный визит в другой магазин очищают прежние попытки", async ({ page }) => {
  await setup(page);
  await page.goto("/cart?shop=test2");
  await expect(page.getByRole("button", { name: /^Любимый товар/ })).toBeVisible();
  await page.evaluate(() =>
    sessionStorage.setItem(
      "korzina:favorite:buyer",
      JSON.stringify({ scope: "fixture-favorite:telegram:fixture", key: "old", input: {} }),
    ),
  );
  await page.route("**/catalog?shop=other", async (route) => {
    const shell = new URL(route.request().url());
    shell.searchParams.set("shop", "test2");
    const response = await route.fetch({ url: shell.href });
    expect(response.status()).toBe(200);
    await route.fulfill({
      response,
      body: htmlFixture(await response.text(), true, { id: "fixture-other", slug: "other" }),
    });
  });
  await page.goto("/catalog?shop=other");
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("korzina:favorite-scope:buyer")))
    .toBe("fixture-other");
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("korzina:favorite:buyer"))).toBeNull();
  await page.goto("/seller/more?store=test2");
  const leave = page.getByRole("button", { name: "Выйти", exact: true });
  await expect(leave).toBeVisible();
  await page.evaluate(() =>
    sessionStorage.setItem(
      "korzina:favorite:seller",
      JSON.stringify({ scope: "seller:test2:fixture", key: "pending", input: { action: "publish" } }),
    ),
  );
  await page.route("**/api/platform/auth/logout*", (route) => route.fulfill({ json: {} }));
  await leave.click();
  await page.getByRole("dialog").getByRole("button", { name: "Выйти", exact: true }).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("korzina:favorite:seller"))).toBeNull();
});
test("B1-CB-01: пример сохраняет любимый товар и личное предложение в обоих режимах кэшбэка", async ({ page }) => {
  const f = await setup(page);
  await page.goto("/seller/favorite-product?shop=test2&store=test2&settings=1");
  await page.getByRole("button", { name: "Проверить на примере" }).click();
  await page.getByRole("button", { name: /Доступные предложения/u }).click();
  await page.getByLabel("Моё личное предложение").check();
  await page.getByLabel("Условная скидка, %").fill("3");
  await page.getByRole("button", { name: "Готово", exact: true }).click();
  await page.getByRole("button", { name: "Выберите любимый товар" }).click();
  await page.getByRole("radio", { name: /Гранола/u }).check();
  await page.getByRole("button", { name: "Готово", exact: true }).click();
  await page.getByText("Данные примера", { exact: true }).click();
  await page.getByLabel("Условный баланс").fill("350");
  const cashback = page.getByRole("region", { name: "Кэшбэк", exact: true });
  await expect(cashback.getByRole("switch")).toBeEnabled();
  await cashback.getByRole("switch").check();
  await expect(
    page.getByRole("button", { name: /Посмотреть вариант с кэшбэком|Вернуть обычный вариант/u }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Доступные предложения · Моё личное предложение/u })).toBeVisible();
  await expect(page.getByRole("button", { name: "Выберите любимый товар" })).toHaveCount(0);
  await expect
    .poll(() => f.calls.filter((c) => c.path.endsWith("/example")).at(-1)?.body)
    .toMatchObject({
      selected: true,
      productId: "granola",
      personalRateBps: 300,
      cashback: { withoutDiscounts: false, spend: true },
    });
  await expect(cashback.getByRole("switch")).toBeChecked();
  await cashback.getByRole("switch").uncheck();
  // The earn quote can be restored from the query cache without a new request.
  await expect(cashback.getByRole("switch")).not.toBeChecked();
  await expect(page.getByRole("button", { name: /Доступные предложения · Моё личное предложение/u })).toBeVisible();
  await expect(page.getByText("Любимый товар −20%", { exact: true })).toBeVisible();
});
test("обе сводки различают замену одного товара другим, срок и окно покупок", async ({ page }) => {
  const f = await setup(page);
  await page.route(/\/api\/seller\/favorite-product(?:\?|$)/u, (route) => {
    const program = f.route(new URL(route.request().url()), undefined) as { defaults: Record<string, unknown> };
    return route.fulfill({
      json: {
        ...program,
        status: "active",
        selectedNames: { granola: "Гранола", kefir: "Кефир" },
        published: {
          ...program.defaults,
          assortment: { mode: "selected", productIds: ["kefir"] },
          threshold: { amountMinor: 10000, windowDays: 7 },
        },
        draft: {
          ...program.defaults,
          assortment: { mode: "selected", productIds: ["granola"] },
          threshold: { amountMinor: 12000, windowDays: 12 },
          durationDays: 5,
          changeDays: 4,
          startMode: "next-day",
        },
      },
    });
  });
  await page.goto("/seller/favorite-product?shop=test2&store=test2&settings=1");
  await page.getByRole("button", { name: "Опубликовать новые условия" }).click();
  const check = async () => {
    await expect(page.getByText("Кефир → Гранола", { exact: true })).toBeVisible();
    await expect(page.getByText(/за 7 дн. → Покупки от .* за 12 дн./u)).toBeVisible();
    await expect(page.getByText("Без срока → 5 дн.", { exact: true })).toBeVisible();
    await expect(page.getByText("Раз в 1 дн. → Раз в 4 дн.", { exact: true })).toBeVisible();
    await expect(page.getByText(/Исключённые товары сразу потеряют скидку/u)).toBeVisible();
  };
  await check();
  await page.getByRole("button", { name: "Назад", exact: true }).last().click();
  await page.getByRole("button", { name: "Проверить на примере" }).click();
  await check();
});
test("участие в открытой корзине обновляется по self без назначенного товара", async ({ page }) => {
  const f = await setup(page);
  let calls = 0;
  await page.route(/\/api\/favorite-product(?:\?|$)/u, (route) => {
    calls++;
    const self = f.route(new URL(route.request().url()), undefined) as Record<string, unknown>;
    return route.fulfill({
      json: {
        ...self,
        nextChangeAt: calls === 1 ? Date.now() + 1600 : null,
        canChoose: calls === 1,
        participation: {
          missingMinor: calls === 1 ? 0 : 12000,
          countedMinor: calls === 1 ? 12000 : 0,
          fromDate: "2026-12-01",
          toDate: "2026-12-02",
          amountMinor: 12000,
        },
      },
    });
  });
  await page.goto("/cart?shop=test2");
  await page.getByRole("button", { name: /^Любимый товар/ }).click();
  const terms = page.getByRole("dialog", { name: "Условия любимого товара" });
  await expect(terms.getByText("20%", { exact: true })).toBeVisible();
  await expect(terms).toContainText(/Осталось купить ещё на 120/u, { timeout: 6500 });
  await expect(terms.getByRole("button", { name: "Выбрать товар", exact: true })).toBeDisabled();
});
