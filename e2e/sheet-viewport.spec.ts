import { expect, type Locator, type Page, test } from "./test";

async function openDetails(page: Page) {
  await page.route(/\/api\/cart(?:\?|$)/, (route) =>
    route.fulfill({ json: { revision: 1, currency: "VND", lines: [], count: 0, totalMinor: 0, adjustments: [] } }),
  );
  await page.route(/\/api\/profile\/addresses(?:\?|$)/, (route) =>
    route.fulfill({ json: { revision: 1, addresses: [] } }),
  );
  await page.route(/\/api\/auth\/contact(?:\?|$)/, (route) =>
    route.fulfill({ json: { phone: null, telegramLinked: true, region: "VN" } }),
  );
  await page.route(/\/api\/auth\/guest(?:\?|$)/, (route) => route.fulfill({ json: {} }));
  await page.route(/\/api\/receiving(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        revision: 1,
        mapsEnabled: false,
        delivery: { mode: "text", payee: "shop" },
        receiving: null,
        savedAddresses: [],
        requiredDetails: [],
        acceptingOrders: true,
        availability: null,
      },
    }),
  );
  await page.route(/\/api\/receiving\/geocode(?:\?|$)/, (route) => route.fulfill({ json: { results: [] } }));
  await page.goto("/profile/addresses?shop=test2");
  await page.getByRole("button", { name: "Добавить адрес" }).click();
  await page.getByRole("button", { name: /Адрес доставки.*Выбрать/ }).click();
  const search = page.getByRole("dialog", { name: "Новый адрес" });
  await search.getByRole("searchbox").fill("Учебный адрес D-BFR-IP01");
  await search.getByRole("button", { name: "Сохранить как написано", exact: true }).click();
  return page.getByRole("dialog", { name: "Детали адреса" });
}

async function geometry(dialog: Locator) {
  return dialog.evaluate((panel) => {
    const scroller = panel.lastElementChild as HTMLElement;
    const bounds = panel.getBoundingClientRect();
    const content = scroller.getBoundingClientRect();
    return {
      innerHeight,
      visualHeight: window.visualViewport?.height,
      offsetTop: window.visualViewport?.offsetTop,
      top: bounds.top,
      bottom: bounds.bottom,
      height: bounds.height,
      contentTop: content.top,
      contentBottom: content.bottom,
      scrollHeight: scroller.scrollHeight,
      scrollTop: scroller.scrollTop,
    };
  });
}

// Controlled event-order regression, not an emulation of the native iOS keyboard.
for (const completion of ["resize", "blur"] as const) {
  test(`D-BFR-IP01: details recover after keyboard dismissal via ${completion}`, async ({ page }, info) => {
    const dialog = await openDetails(page);
    const floor = dialog.getByRole("textbox", { name: "Этаж", exact: true });
    await floor.fill("7");
    const before = await geometry(dialog);
    await page.evaluate(() => {
      const viewport = window.visualViewport;
      if (!viewport) throw new Error("VisualViewport is unavailable");
      Object.defineProperties(viewport, {
        height: { configurable: true, value: 412 },
        offsetTop: { configurable: true, value: 32 },
      });
      viewport.dispatchEvent(new Event("resize"));
    });
    await expect(dialog).toHaveCSS("bottom", "400px");
    await expect.poll(async () => (await geometry(dialog)).height).toBeLessThanOrEqual(404);
    const keyboard = await geometry(dialog);
    await page.evaluate((completion) => {
      const viewport = window.visualViewport;
      if (!viewport) throw new Error("VisualViewport is unavailable");
      Reflect.deleteProperty(viewport, "height");
      Reflect.deleteProperty(viewport, "offsetTop");
      // Restored metrics are available on window resize or completion of editing,
      // without another visualViewport event. Retain focus in the resize branch.
      if (completion === "resize") window.dispatchEvent(new Event("resize"));
      else (document.activeElement as HTMLElement).blur();
    }, completion);
    await expect(dialog).toHaveCSS("bottom", "0px");
    await expect.poll(async () => (await geometry(dialog)).height).toBeGreaterThan(keyboard.height + 100);
    const restored = await geometry(dialog);
    expect(Math.abs(restored.bottom - before.bottom)).toBeLessThanOrEqual(2);
    expect(restored.contentBottom).toBeLessThanOrEqual(restored.bottom);
    if (completion === "resize") await expect(floor).toBeFocused();
    else await expect(floor).not.toBeFocused();
    await expect(floor).toHaveValue("7");
    const comment = dialog.getByRole("textbox", { name: "Комментарий курьеру" });
    await comment.fill("Учебный черновик");
    const save = dialog.getByRole("button", { name: "Сохранить", exact: true });
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport({ ratio: 1 });
    await expect(save).toBeEnabled();
    await expect(comment).toHaveValue("Учебный черновик");
    await info.attach("viewport-geometry", {
      body: JSON.stringify({ completion, before, keyboard, restored }),
      contentType: "application/json",
    });
    // Reopen the same details draft through Back; do not save a record or an order.
    await dialog.getByRole("button", { name: "Назад", exact: true }).click();
    await page
      .getByRole("dialog", { name: "Новый адрес" })
      .getByRole("button", { name: "Сохранить как написано", exact: true })
      .click();
    await expect(floor).toHaveValue("7");
    await expect(comment).toHaveValue("Учебный черновик");
    await dialog.getByRole("button", { name: "Закрыть", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole("button", { name: /Адрес доставки.*Выбрать/ }).click();
    await expect(page.getByRole("dialog", { name: "Новый адрес" })).toBeVisible();
  });
}

test("D-BFR-IP01: shared phone sheet restores after editing without saving", async ({ page }) => {
  await page.route(/\/api\/auth\/contact(?:\?|$)/, (route) =>
    route.fulfill({ json: { phone: null, telegramLinked: false, region: "VN" } }),
  );
  await page.goto("/profile?shop=test2");
  await page.getByRole("button", { name: "У меня нет Telegram", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Телефон для заказа" });
  const phone = dialog.getByRole("textbox", { name: /Номер телефона/ });
  await phone.fill("+84912345678");
  await page.evaluate(() => {
    const viewport = window.visualViewport;
    if (!viewport) throw new Error("VisualViewport is unavailable");
    Object.defineProperty(viewport, "height", { configurable: true, value: 412 });
    viewport.dispatchEvent(new Event("resize"));
  });
  await expect(dialog).toHaveCSS("bottom", "432px");
  await page.evaluate(() => {
    if (window.visualViewport) Reflect.deleteProperty(window.visualViewport, "height");
    (document.activeElement as HTMLElement).blur();
  });
  await expect(dialog).toHaveCSS("bottom", "0px");
  await expect(phone).toHaveValue("+84912345678");
  await expect(dialog.getByRole("button", { name: "Сохранить", exact: true })).toBeInViewport({ ratio: 1 });
  await dialog.getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(dialog).toHaveCount(0);
});
