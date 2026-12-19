import { madeToOrderFixture } from "./made-to-order-fixture";
import { r6Detail } from "./r6-data";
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
  await text.fill("Учебный черновик");
  await text.fill("");
  await text.press("Escape");
  await expect(request).toHaveCount(0);
  const order = page.getByRole("button", { name: "Заказать", exact: true });
  await expect(order).toBeFocused();
  await order.press("Enter");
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

test("BUG-043: старый заказ обеих сторон загружает новое фото live и после reload", async ({ page }) => {
  test.setTimeout(45_000);
  const fixture = await madeToOrderFixture(page);
  const sellerSignals: ((data: string) => void)[] = [];
  await page.routeWebSocket(/\/api\/seller\/orders\/live\?/, (socket) => {
    sellerSignals.push((data) => socket.send(data));
    socket.send(JSON.stringify({ topic: "orders", cursor: 7 }));
  });
  let photo: (typeof r6Detail.lines)[number]["image"] = null;
  const saved = {
    ...r6Detail,
    version: 7,
    canCancel: true,
    canReplaceProof: false,
    compositionAccess: { allowed: false },
    lines: [r6Detail.lines[0]],
  };
  const order = () => ({ ...saved, lines: saved.lines.map((line) => ({ ...line, image: photo })) });
  for (const path of [/\/api\/orders\/128(?:\?|$)/, /\/api\/seller\/orders\/128(?:\?|$)/])
    await page.route(path, (route) => route.fulfill({ json: order() }));
  // Establish the fixture's buyer marker before every document starts.
  // An unrelated outgoing home socket must not satisfy the connection wait.
  await page.addInitScript(() => localStorage.setItem("korzina:korzina-demo-test2:buyer", "1"));
  const loaded = async (path: string) => {
    const image = page.locator("[data-product-photo] img").first();
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        image.evaluate((img) => ({
          loaded: (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0,
          src: (img as HTMLImageElement).currentSrc,
        })),
      )
      .toMatchObject({ loaded: true, src: expect.stringContaining(path) });
  };
  for (const role of ["buyer", "seller"] as const) {
    photo = null;
    const signals = role === "buyer" ? fixture.buyerSignals : sellerSignals;
    const beforeNavigation = signals.length;
    await page.goto(role === "buyer" ? "/orders/128?shop=test2" : "/seller/orders/128?shop=test2&store=test2");
    await expect(page.locator("[data-product-photo]").first()).toBeVisible();
    await expect(page.locator("[data-product-photo] img")).toHaveCount(0);
    await expect.poll(() => signals.length).toBeGreaterThan(beforeNavigation);
    for (const path of ["/seed/tomato-photo-400.webp", "/seed/cucumber-400.webp"]) {
      photo = { src: path, srcSet: `${path} 400w`, original: { src: path }, cropPosition: { x: 0.3, y: 0.6 } };
      signals.at(-1)?.(JSON.stringify({ topic: "catalog" }));
      await loaded(path);
      const beforeReload = signals.length;
      await page.reload();
      await loaded(path);
      await expect.poll(() => signals.length).toBeGreaterThan(beforeReload);
    }
    expect(saved.lines[0].image).toBeNull();
  }
});
