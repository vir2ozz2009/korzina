import { htmlFixture } from "./favorite-product-data";
import { favoriteFixture } from "./favorite-product-fixture";
import { expect, type Page, test } from "./test";

async function setup(page: Page, scene = "first") {
  const f = favoriteFixture(scene);
  await page.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.pathname.startsWith("/api/")) {
      const data = f.route(url, req.postData() ? req.postDataJSON() : undefined, req.headers()["idempotency-key"]);
      if (data !== undefined) return route.fulfill({ json: data });
      return route.fulfill({ status: 404, json: { error: { message: "Нет данных" } } });
    }
    if (req.resourceType() === "document") {
      const resp = await route.fetch();
      return route.fulfill({ response: resp, body: htmlFixture(await resp.text(), f.published) });
    }
    return route.continue();
  });
  return f;
}
test("13.3 продавец сохраняет черновик и публикует из примера", async ({ page }) => {
  const f = await setup(page);
  await page.goto("/seller/promotions?store=test2");
  await page.getByRole("button", { name: /Настроить программу/u }).click();
  await page.getByLabel("Скидка, %").fill("25");
  await page.getByLabel("Выбранные товары").check();
  await page.getByRole("button", { name: /Выбрать товары · 0/u }).click();
  await page.getByRole("searchbox").fill("гранола");
  await page.getByLabel(/Гранола с орехами/u).check();
  await page.getByRole("button", { name: "Готово · 1" }).click();
  await page.getByRole("button", { name: "Сохранить черновик" }).click();
  await expect(page.getByText(/Черновик сохранён/u)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Скидка, %")).toHaveValue("25");
  await page.getByRole("button", { name: "Проверить на примере" }).click();
  await expect(page.getByRole("heading", { name: "Ваш заказ" })).toBeVisible();
  await page.getByRole("button", { name: "Выберите любимый товар" }).click();
  await page.getByRole("radio", { name: /Гранола/u }).check();
  await page.getByRole("button", { name: "Готово", exact: true }).click();
  await expect(page.getByRole("button", { name: "Выберите любимый товар" })).toHaveCount(0);
  await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
  await expect(page.getByText("Условия опубликованы. Программа действует.")).toBeVisible();
  expect(f.calls.filter((c) => c.path === "/api/seller/favorite-product" && c.body).map((c) => c.body)).toMatchObject([
    { action: "save", expectedRevision: 0 },
    { action: "publish", expectedRevision: 1, terms: { rateBps: 2500, assortment: { productIds: ["granola"] } } },
  ]);
});
async function choose(page: Page) {
  await page.goto("/cart?shop=test2");
  await page.getByRole("button", { name: "Выберите любимый товар" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Выбрать товар" }).click();
  const search = page.getByRole("searchbox");
  await search.fill("гранола");
  await page.getByRole("button", { name: /Гранола с орехами.*пример цены/u }).click();
  await page.getByRole("radio", { name: /600 г/u }).check();
  await expect(page.getByText("По текущим ценам · 600 г")).toBeVisible();
  await page.getByRole("button", { name: "Подтвердить выбор", exact: true }).click();
}
test("13.3 выбор из корзины, фасовка примера и возврат в профиль после перезагрузки", async ({ page }) => {
  const f = await setup(page);
  await choose(page);
  await expect(page).toHaveURL(/\/cart\?/u);
  await expect(page.getByRole("button", { name: "Выберите любимый товар" })).toHaveCount(0);
  expect(f.calls.filter((c) => c.path === "/api/favorite-product" && c.body).map((c) => c.body)).toMatchObject([
    { variantId: "g600", productId: "granola", priceRevision: "price:g600" },
  ]);
  expect(f.calls.filter((c) => c.path === "/api/cart" && c.body)).toHaveLength(0);
  await page.goto("/profile?shop=test2");
  await page.getByRole("button", { name: "Любимый товар", exact: true }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Гранола с орехами" })).toBeVisible();
});
test("13.3 неизвестный исход переживает reload и сначала проверяется по исходному ключу", async ({ page }) => {
  const f = await setup(page);
  await page.route(/\/api\/favorite-product(?:\?|$)/u, async (route) => {
    const req = route.request();
    if (req.method() !== "POST") return route.fallback();
    f.route(new URL(req.url()), req.postDataJSON(), req.headers()["idempotency-key"]);
    await route.abort("failed");
  });
  await choose(page);
  await expect(page.getByRole("dialog", { name: "Результат не подтверждён" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Проверить", exact: true }).click();
  await expect(page).toHaveURL(/\/cart\?/u);
  const sent = f.calls.filter((c) => c.path === "/api/favorite-product" && c.body);
  expect(sent).toHaveLength(1);
  expect(f.calls.filter((c) => c.path === "/api/favorite-product/result").map((c) => c.body)).toEqual([
    { key: sent[0].key },
  ]);
});
test("13.3 открытая витрина реагирует на первую публикацию, отключение и выход", async ({ page }) => {
  const f = await setup(page, "off");
  await page.goto("/p/granola?shop=test2");
  await expect(page.getByRole("heading", { name: "Гранола с орехами" })).toBeVisible();
  expect(f.calls.filter((c) => c.path.endsWith("/prices"))).toHaveLength(0);
  f.setPublished(true);
  await page.evaluate(() => window.dispatchEvent(new Event("korzina:pricing")));
  await expect(page.getByRole("button", { name: "Выбрать любимым" })).toBeVisible();
  await expect.poll(() => f.calls.filter((c) => c.path.endsWith("/prices")).length).toBeGreaterThan(0);
  f.setPublished(false);
  await page.evaluate(() => window.dispatchEvent(new Event("korzina:pricing")));
  await expect(page.getByRole("button", { name: "Выбрать любимым" })).toHaveCount(0);
  f.setSelected("granola");
  f.setPublished(true);
  await page.evaluate(() => window.dispatchEvent(new Event("korzina:pricing")));
  await expect(page.getByRole("button", { name: "Условия любимого товара" })).toBeVisible();
  await page.goto("/profile?shop=test2");
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(page.getByRole("button", { name: "Войти", exact: true })).toBeVisible();
  const reads = f.calls.filter((c) => c.path.endsWith("/prices")).length;
  await page.goto("/p/granola?shop=test2");
  await expect(page.getByRole("button", { name: "Выбрать любимым" })).toBeVisible();
  expect(f.calls.filter((c) => c.path.endsWith("/prices"))).toHaveLength(reads);
});
