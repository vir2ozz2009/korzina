import type { Cart } from "../src/shared/contracts/cart";
import { expect, type Page } from "./test";

// Uses the isolated Worker fixture through the existing @home-cart CI entry.
export async function checkRegularOrders(page: Page) {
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
  await expect(page.getByRole("dialog", { name: "Как часто?" })).toHaveCount(0);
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

  // D-15.1-01: a fresh reminder URL must open the original order's check,
  // without changing a nonempty cart until the buyer confirms the addition.
  const empty = await (await page.request.get("/api/cart?shop=test2")).json();
  const existing = await page.request.post("/api/cart?shop=test2", {
    data: { variantId: "sku-05", quantity: 1, expectedRevision: empty.revision },
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  expect(existing.status()).toBe(200);
  const before: Cart = await existing.json();
  const receivingBefore = await (await page.request.get("/api/receiving?shop=test2")).json();
  expect(receivingBefore.time).toBeNull();
  expect(order.time).toBeTruthy();
  await page.goto(`/orders/${order.number}?shop=test2&repeat=1`);
  const repeat = page.getByRole("dialog", { name: "Повторить заказ", exact: true });
  await expect(repeat).toBeVisible();
  await expect(page).toHaveURL((url) => url.searchParams.has("repeat"));
  const oldLine = order.lines[0];
  await expect(repeat.getByText(oldLine.name, { exact: true })).toBeVisible();
  await expect(repeat.getByText(before.lines[0].name, { exact: true })).toHaveCount(0);
  expect(await (await page.request.get("/api/cart?shop=test2")).json()).toEqual(before);
  await repeat.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(repeat).toHaveCount(0);
  await page.reload();
  await expect(repeat).toBeVisible();
  await repeat.getByRole("button", { name: "Добавить в корзину", exact: true }).click();
  await expect(page).toHaveURL(/\/cart\?shop=test2$/);
  const after: Cart = await (await page.request.get("/api/cart?shop=test2")).json();
  expect(after.lines.map(({ variantId, quantity }) => ({ variantId, quantity }))).toEqual(
    expect.arrayContaining([
      { variantId: "sku-05", quantity: 1 },
      { variantId: oldLine.variantId, quantity: oldLine.quantity },
    ]),
  );
  expect(after.lines).toHaveLength(2);
  expect(await (await page.request.get("/api/receiving?shop=test2")).json()).toMatchObject({
    receiving: receivingBefore.receiving,
    time: receivingBefore.time,
  });
  await page.goto(`/orders/${order.number}?shop=test2`);
  await expect(page.getByRole("heading", { name: `Заказ №${order.number}` })).toBeVisible();
  await expect(repeat).toHaveCount(0);
  await page.getByRole("button", { name: "Повторить заказ", exact: true }).click();
  await expect(repeat).toBeVisible();
  await repeat.getByRole("button", { name: "Назад", exact: true }).click();

  await page.goto("/profile?shop=test2");
  await expect(page.getByText("Регулярный заказ · каждые 14 дней", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Изменить", exact: true }).click();
  await page.getByRole("radio", { name: "30 дней", exact: true }).check();
  await page.getByRole("button", { name: "Готово", exact: true }).click();
  await expect(page.getByText("Регулярный заказ · каждые 30 дней", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Как часто?" })).toHaveCount(0);
  await page.getByRole("button", { name: "Отключить", exact: true }).click();
  await expect(page.locator(".ro-profile-regular")).toHaveCount(0);
  await page.goto("/seller/orders?shop=test2&store=test2&regular=1");
  await expect(page.getByRole("button", { name: `Открыть заказ №${order.number}` })).toBeVisible();
  await page.getByRole("button", { name: `Открыть заказ №${order.number}` }).click();
  await expect(page.getByRole("heading", { name: `Заказ №${order.number}` })).toBeVisible();
  await expect(page.getByText("Регулярный", { exact: true })).toBeVisible();
}
