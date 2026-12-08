import { expect, test } from "../test";

test.use({ screenshot: "off" });
test("14.4: форма, шторка 360/390/412, акция, unknown старта и reload без повторной отправки", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000);
  expect(baseURL, "Учебная сессия доступна только локальному E2E worker").toMatch(/^http:\/\/127\.0\.0\.1(?::|\/)/);
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  try {
    expect((await context.request.post("/__e2e/test2/seller")).status()).toBe(204);
    expect((await context.request.post("/__e2e/test2/broadcasts", { data: "setup" })).status()).toBe(204);
    const title = `Овощная неделя ${Date.now()}`;
    const promotion = await context.request.post("/api/seller/promotions?store=test2", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      data: {
        action: "publish",
        revision: 0,
        terms: {
          kind: "code",
          name: title,
          code: `ОВОЩИ${Date.now()}`,
          discount: { type: "percent", value: 1000 },
          scope: { type: "all" },
          confirmed: false,
        },
      },
    });
    expect(promotion.ok(), await promotion.text()).toBeTruthy();
    await promotion.json();
    const page = await context.newPage();
    await page.goto("/seller/promotions?shop=test2&store=test2");
    await page.getByRole("button", { name: "Рассылка", exact: true }).click();
    const send = page.getByRole("button", { name: "Отправить 42 покупателям", exact: true });
    await expect(page.getByText("Добавьте текст сообщения", { exact: true })).toHaveCount(0);
    await send.click();
    await expect(page.getByLabel("Текст сообщения", { exact: true })).toBeFocused();
    await expect(page.getByRole("button", { name: "Прислать себе в Telegram" })).toBeDisabled();
    await page.getByLabel("Заголовок", { exact: true }).fill("Свежие томаты уже в магазине");
    await page
      .getByLabel("Текст сообщения", { exact: true })
      .fill("Привезли сладкие черри 🍅\nЗагляните за свежими овощами к ужину.");
    for (const width of [360, 390, 412]) {
      await page.setViewportSize({ width, height: 844 });
      await page.getByRole("radio", { name: "Открыть товар", exact: true }).check();
      if (width !== 360)
        await page
          .getByRole("button", { name: /Выбрать товар|Томаты/ })
          .first()
          .click();
      const picker = page.getByRole("dialog", { name: "Выбрать товар", exact: true });
      await expect(picker).toBeVisible();
      await picker.getByLabel("Поиск товара", { exact: true }).fill("Томат");
      await expect
        .poll(async () => {
          const bounds = await picker.boundingBox();
          return !!bounds && bounds.y >= 0 && bounds.y + bounds.height <= 844.5;
        })
        .toBe(true);
      await picker.getByRole("button", { name: "Закрыть", exact: true }).click();
      await expect(picker).toBeHidden();
      await expect(page.getByRole("button", { name: "Выбрать товар", exact: true })).toBeFocused();
    }
    await page.getByRole("button", { name: "Выбрать товар", exact: true }).click();
    const picker = page.getByRole("dialog", { name: "Выбрать товар", exact: true });
    await picker
      .getByRole("button", { name: /Томаты/ })
      .first()
      .click();
    await expect(picker).toBeHidden();
    await page.getByRole("radio", { name: "Открыть магазин", exact: true }).check();
    // A real published promotion fills the same form; it never starts a broadcast.
    await page.getByRole("button", { name: "Назад", exact: true }).first().click();
    await page
      .getByRole("button", { name: new RegExp(title) })
      .first()
      .click();
    await page.getByRole("button", { name: "Сообщить в Telegram", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Заменить сообщение?", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Оставить", exact: true }).click();
    await expect(page.getByLabel("Заголовок", { exact: true })).toHaveValue("Свежие томаты уже в магазине");
    await page.getByRole("button", { name: "Назад", exact: true }).first().click();
    await page
      .getByRole("button", { name: new RegExp(title) })
      .first()
      .click();
    await page.getByRole("button", { name: "Сообщить в Telegram", exact: true }).click();
    await page.getByRole("button", { name: "Заменить", exact: true }).click();
    await expect(page.getByLabel("Заголовок", { exact: true })).toHaveValue(title);
    await page.getByLabel("Текст сообщения", { exact: true }).fill("а".repeat(1025));
    await expect(send).toBeDisabled();
    await page.getByLabel("Текст сообщения", { exact: true }).fill("Свежие овощи для вашего ужина 🍅");
    // Test delivery is stubbed at the browser boundary; no synthetic bot is contacted.
    await page.route("**/api/seller/broadcasts/test?*", (route) => route.fulfill({ json: { ok: false } }));
    await page.getByRole("button", { name: "Прислать себе в Telegram" }).click();
    await expect(
      page.getByText("Не удалось отправить. Откройте бота и попробуйте ещё раз", { exact: true }),
    ).toHaveCount(1);
    let starts = 0;
    await page.route("**/api/seller/broadcasts?*", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      starts++;
      await route.fetch();
      await route.abort("failed");
    });
    await send.click();
    await page.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(page.getByLabel("Текст сообщения", { exact: true })).toHaveValue("");
    await expect(page.getByText("Рассылка отправляется", { exact: true }).first()).toBeVisible();
    await page.reload();
    await expect(page.getByText("Рассылка отправляется", { exact: true }).first()).toBeVisible();
    expect(starts).toBe(1);
    const state = await (await context.request.get("/api/seller/broadcasts?store=test2")).json();
    expect(state.rows.filter((row: { title: string }) => row.title === title)).toHaveLength(1);
  } finally {
    await context.request.post("/__e2e/test2/broadcasts", { data: "finish", timeout: 5000 });
    await context.close();
  }
});
