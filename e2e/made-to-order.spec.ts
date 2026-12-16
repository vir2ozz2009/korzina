import { madeToOrderFixture } from "./made-to-order-fixture";
import { expect, test } from "./test";

test("MADE-TO-ORDER / RESTOCK-ASK: заявка → цена → корзина и просьба о поступлении", async ({ page }) => {
  const fixture = await madeToOrderFixture(page, 3);
  const { initial, long, buyerSignals } = fixture;
  await page.goto("/p/cake?shop=test2");
  await page.evaluate(() => {
    const context = JSON.parse(document.getElementById("shop-context")?.textContent ?? "null");
    localStorage.setItem(`korzina:${context?.id ?? "unknown"}:buyer`, "1");
  });
  await page.getByRole("button", { name: "Заказать", exact: true }).click();
  const request = page.getByRole("dialog");
  const text = request.getByRole("textbox", { name: "Опишите, что нужно" });
  await text.fill("а".repeat(899));
  await expect(request.getByText("899 / 1000")).toHaveCount(0);
  await text.fill("а".repeat(900));
  await expect(request.getByText("900 / 1000")).toBeVisible();
  await text.fill(initial);
  await request.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(page.locator(".m-chat-history")).toContainText(initial);
  await page.goto("/seller/applications/application?shop=test2&store=test2");
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 722 },
  ]) {
    await page.setViewportSize(viewport);
    const input = page.getByRole("textbox", { name: "Сообщение", exact: true });
    await expect(input).toBeVisible();
    await expect
      .poll(
        async () => {
          const box = await input.boundingBox();
          return !!box && box.y >= 0 && box.y + box.height <= viewport.height;
        },
        { message: `Ввод внутри окна ${viewport.width}×${viewport.height}` },
      )
      .toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("textbox", { name: "Сообщение", exact: true }).fill("Какие ягоды добавить?");
  await page.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(page.locator(".m-chat-history")).toContainText("Какие ягоды добавить?");
  await page.goto("/applications/application?shop=test2");
  await page.getByRole("textbox", { name: "Сообщение", exact: true }).fill("Клубнику");
  await page.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(page.locator(".m-chat-history")).toContainText("Клубнику");
  await page.goto("/seller/applications/application?shop=test2&store=test2");
  await page.getByRole("button", { name: "Предложить цену", exact: true }).click();
  const editor = page.getByRole("dialog");
  await expect(editor.getByRole("textbox", { name: "Описание" })).toHaveValue(initial);
  await editor.getByRole("textbox", { name: "Сумма" }).fill("3200");
  await editor.getByRole("textbox", { name: "Описание" }).fill(long);
  await editor.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(page.locator(".m-offer")).toContainText(long);
  fixture.unread = 0;
  const previousSockets = buyerSignals.length;
  await page.goto("/?shop=test2");
  await expect(page.getByRole("button", { name: "Сообщения, непрочитанных: 3", exact: true })).toBeVisible();
  await expect.poll(() => buyerSignals.length).toBeGreaterThan(previousSockets);
  fixture.unread = 1;
  buyerSignals.at(-1)?.(JSON.stringify({ topic: "orders" }));
  await expect(page.getByRole("button", { name: "Сообщения, непрочитанных: 4", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Сообщения, непрочитанных: 4", exact: true })).toBeVisible();
  fixture.historyDelay = 220;
  await page.getByRole("button", { name: "Сообщения, непрочитанных: 4", exact: true }).click();
  await page.locator(".message-row").filter({ hasText: "Блинный торт" }).click();
  await expect(page.locator(".m-chat-history")).toContainText("Какие ягоды добавить?");
  await expect(page.locator(".m-chat-history")).toContainText("Клубнику");
  await expect.poll(() => fixture.unread).toBe(0);
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(page.locator(".message-row").filter({ hasText: "Блинный торт" }).locator(".count-badge")).toHaveCount(0);
  await expect(page.locator(".message-row").filter({ hasText: "Заказ №47" }).locator(".count-badge")).toHaveText("3");
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(page.getByRole("button", { name: "Сообщения, непрочитанных: 3", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Сообщения, непрочитанных: 4", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Сообщения, непрочитанных: 3", exact: true }).click();
  await page.locator(".message-row").filter({ hasText: "Блинный торт" }).click();
  await page.locator(".m-offer").getByRole("button", { name: "В корзину", exact: true }).click();
  await page.getByRole("button", { name: "Перейти в корзину", exact: true }).click();
  await expect(page.locator(".m-quote-line")).toContainText(long);
  await expect(page.locator(".m-quote-line")).not.toContainText("1 шт.");
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.locator(".m-quote-line").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await page.goto("/p/berry?shop=test2");
  await page.getByRole("button", { name: "Привезите ещё", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ждёте ✓", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Ждёте ✓", exact: true }).click();
  await expect(page.getByRole("button", { name: "Привезите ещё", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});
