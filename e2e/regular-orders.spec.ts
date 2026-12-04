import { expect, test } from "./test";

test("15.1: ordinary checkout enables selected period; profile changes/disable and saved regular orders", async ({
  page,
}) => {
  test.skip(
    !!process.env.E2E_BASE_URL && !process.env.E2E_BASE_URL.includes("127.0.0.1"),
    "Local real-API fixture only; published demo uses existing teaching accounts",
  );
  expect((await page.request.post("/__e2e/test2/seller")).status()).toBe(204);
  expect((await page.request.post("/__e2e/test2/buyer")).status()).toBe(204);
  const program = await (await page.request.get("/api/seller/regular-orders?store=test2")).json();
  expect(
    (
      await page.request.post("/api/seller/regular-orders?store=test2", {
        data: { active: true, rateBps: 500, expectedVersion: program.program.version },
        headers: { "Idempotency-Key": crypto.randomUUID() },
      })
    ).status(),
  ).toBe(200);
  const cart = await (await page.request.get("/api/cart?shop=test2")).json();
  const added = await page.request.post("/api/cart?shop=test2", {
    data: { variantId: "sku-03", quantity: 1, expectedRevision: cart.revision },
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  expect(added.status()).toBe(200);
  const current = await added.json();
  expect(
    (
      await page.request.post("/api/receiving?shop=test2", {
        data: { receiving: { mode: "pickup" }, expectedRevision: current.revision, complete: true },
        headers: { "Idempotency-Key": crypto.randomUUID() },
      })
    ).status(),
  ).toBe(200);
  await page.goto("/cart?shop=test2");
  await page.getByRole("checkbox", { name: /Сделать заказ регулярным/ }).click();
  await page.getByRole("radio", { name: "14 дней", exact: true }).check();
  await page.getByRole("button", { name: "Готово", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: /Регулярный заказ · каждые 14 дней/ })).toBeChecked();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: /Регулярный заказ · каждые 14 дней/ })).toBeChecked();
  await page.getByRole("button", { name: /^(Продолжить|Оформить заказ|К времени и оплате)/ }).click();
  await page.getByRole("button", { name: /^Выбрать время/ }).click();
  const time = page.getByRole("dialog", { name: /Когда заберёте/ });
  await time.locator('input[type="radio"]:enabled').first().check();
  await time.getByRole("button", { name: /^Выбрать \d/ }).click();
  await page.getByRole("button", { name: /^К оплате/ }).click();
  await page.getByRole("radio", { name: /Наличные/ }).check();
  const placed = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/api/checkout" && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: /^Оформить заказ/ }).click();
  const response = await placed;
  expect(response.status()).toBe(201);
  const order = await response.json();
  expect(order.regular).toBe(true);
  await page.goto("/profile?shop=test2");
  await expect(page.getByText("Регулярный заказ · каждые 14 дней", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Изменить", exact: true }).click();
  await page.getByRole("radio", { name: "30 дней", exact: true }).check();
  await page.getByRole("button", { name: "Готово", exact: true }).click();
  await expect(page.getByText("Регулярный заказ · каждые 30 дней", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Отключить", exact: true }).click();
  await expect(page.locator(".ro-profile-regular")).toHaveCount(0);
  await page.goto("/seller/orders?shop=test2&store=test2&regular=1");
  await expect(page.getByRole("button", { name: `Открыть заказ №${order.number}` })).toBeVisible();
  await page.getByRole("button", { name: `Открыть заказ №${order.number}` }).click();
  await expect(page.getByRole("heading", { name: `Заказ №${order.number}` })).toBeVisible();
  await expect(page.getByText("Регулярный", { exact: true })).toBeVisible();
});
