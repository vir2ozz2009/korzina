import { expect, test } from "../test";

test("14.3: received order → review → seller response/hide → author edit → public projection", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(60_000);
  test.skip(!baseURL?.startsWith("http://127.0.0.1"), "Uses isolated localhost test2 data");
  const buyer = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } }),
    seller = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  try {
    expect(
      (
        await buyer.request.post("/api/auth/contact?shop=test2", {
          data: { phone: "+84912345678", confirmed: true },
          headers: { "Idempotency-Key": crypto.randomUUID() },
        })
      ).status(),
    ).toBe(200);
    const prepared = await buyer.request.post("/__e2e/test2/reviews");
    expect(prepared.ok()).toBe(true);
    const { number } = await prepared.json();
    expect((await seller.request.post("/__e2e/test2/seller")).status()).toBe(204);
    const page = await buyer.newPage();
    await page.goto(`/orders/${number}?shop=test2`);
    await page.getByRole("button", { name: "Оценить", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "Оценить товар" });
    await editor.getByRole("radio", { name: "5 из 5" }).check();
    await editor.getByLabel("Комментарий — необязательно").fill("Учебный отзыв 14.3");
    for (const width of [360, 390, 412]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(editor.getByRole("button", { name: "Отправить" })).toBeInViewport();
      expect(await editor.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await editor.getByRole("button", { name: "Отправить" }).click();
    await expect(editor).toBeHidden();
    await expect(page.getByText("Комментарий опубликован")).toBeVisible();
    const staff = await seller.newPage();
    await staff.goto("/seller/products?shop=test2&store=test2");
    await staff.getByRole("button", { name: "Отзывы о товаре Томаты на ветке" }).click();
    await expect(staff).toHaveURL(/product=product-01/u);
    await staff.getByRole("button").filter({ hasText: "Учебный отзыв 14.3" }).click();
    let detail = staff.getByRole("dialog", { name: "Отзыв", exact: true });
    await detail.getByRole("button", { name: "Ответить", exact: true }).click();
    await staff.getByRole("textbox", { name: "Ответ магазина", exact: true }).fill("Спасибо за отзыв!");
    await staff.getByRole("dialog").getByRole("button", { name: "Сохранить", exact: true }).click();
    detail = staff.getByRole("dialog", { name: "Отзыв", exact: true });
    await expect(detail.getByText("Спасибо за отзыв!")).toBeVisible();
    await detail.getByRole("button", { name: "Скрыть комментарий" }).click();
    await expect(detail.getByRole("button", { name: "Показать комментарий" })).toBeVisible();
    await page.goto("/p/product-01?shop=test2");
    await expect(page.getByText("5,0 · 1 оценка")).toBeVisible();
    await expect(page.getByText("Учебный отзыв 14.3")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Все отзывы ›" })).toHaveCount(0);
    await page.goto(`/orders/${number}?shop=test2`);
    await page.getByRole("button", { name: "Изменить отзыв" }).click();
    await page.getByRole("dialog").getByLabel("Комментарий — необязательно").fill("Обновлённый учебный отзыв 14.3");
    await page.getByRole("dialog").getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Ваш отзыв", exact: true })).toBeHidden();
    await expect(page.getByText("Комментарий увидит только магазин")).toBeVisible();
    await expect(page.getByText("Спасибо за отзыв!")).toHaveCount(0);
    await staff.reload();
    await staff.getByRole("button").filter({ hasText: "Обновлённый учебный отзыв 14.3" }).click();
    await staff.getByRole("dialog").getByRole("button", { name: "Показать комментарий" }).click();
    await page.goto("/p/product-01?shop=test2");
    await expect(page.getByText("Обновлённый учебный отзыв 14.3")).toBeVisible();
    await page.getByRole("button", { name: "Все отзывы ›" }).click();
    await expect(
      page.getByRole("dialog", { name: "Оценки и отзывы" }).getByText("Обновлённый учебный отзыв 14.3"),
    ).toBeVisible();
  } finally {
    await buyer.close();
    await seller.close();
  }
});
