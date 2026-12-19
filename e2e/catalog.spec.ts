import { browseCatalog, searchCatalog, shopByList } from "./catalog-journeys";
import { freshPage } from "./fresh-page";
import { captureApi, cartClick, openCart, openHome } from "./home-cart";
import { checkCartTopup } from "./promo-topup";
import { checkRegularOrders } from "./regular-orders";
import { type APIRequestContext, expect, type Page, test } from "./test";

test("13.1-IPH-01: native product link preserves the shop after returning from profile", async ({ page }) => {
  await page.goto("/?shop=test2");
  await page.getByRole("button", { name: "Профиль", exact: true }).click();
  await expect(page).toHaveURL(/\/profile\?shop=test2$/u);
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  const product = page.locator("article a").first();
  await expect(product).toBeVisible();
  const name = await product.getAttribute("aria-label");
  const href = await product.getAttribute("href");
  if (!href || !name) throw new Error("Missing product link");
  await product.click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(page).toHaveURL((url) => url.searchParams.get("shop") === "test2");
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(product).toBeVisible();
  // A native link open (e.g. iOS link preview) does not run the SPA click handler.
  await page.goto(new URL(href, page.url()).href);
  await expect(page).toHaveURL((url) => url.pathname.startsWith("/p/") && url.searchParams.get("shop") === "test2");
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(page.getByText("Товар больше недоступен", { exact: true })).toHaveCount(0);
});

test("Каталог: категории, поиск и список", async ({ browser, baseURL }) => {
  test.setTimeout(105_000);
  await test.step("B3: категории → подкатегория → товар → назад; бренд и прямые ссылки", () =>
    freshPage(browser, baseURL, browseCatalog));
  await test.step("B5: опечатка, корзина после очистки и возврат со страницы поиска", () =>
    freshPage(browser, baseURL, searchCatalog));
  await test.step("B5b: единые плитки списка, ограничения ввода и ингредиенты блюда", () =>
    freshPage(browser, baseURL, shopByList));
});

test("Корзина: изменения количества и предложения @home-cart", async ({ browser, baseURL }) => {
  test.setTimeout(60_000);
  await test.step("П2, §3.1: от категории и фасовки до удаления и возврата @home-cart", () =>
    freshPage(browser, baseURL, shopAndRestore));
  if (baseURL && new URL(baseURL).hostname === "127.0.0.1")
    await test.step("§3.1: изменение цены и остатка обновляет текущую корзину @home-cart", () =>
      freshPage(browser, baseURL, (page) => acceptChangedOffer(page, page.request)));
});

async function shopAndRestore(page: Page) {
  const api = captureApi(page);
  await openHome(page, api);
  await page.locator('a[href="/c/home"]').click();
  const reviews = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/reviews/public/product-01",
  );
  await page
    .getByRole("link", { name: /Томаты/ })
    .first()
    .click();
  const packs = page.getByRole("group", { name: "Фасовки" });
  await packs.getByRole("button", { name: /^500 г ·/ }).click();
  await cartClick(page, "Добавить в корзину");
  await reviews;
  await openCart(page, api);
  await cartClick(page, "Увеличить количество");
  await expect(page.getByRole("status", { name: "Количество", exact: true })).toHaveText("2");
  await cartClick(page, "Уменьшить количество");
  await expect(page.getByRole("status", { name: "Количество", exact: true })).toHaveText("1");
  await cartClick(page, /^Удалить Томаты/);
  await expect(page.getByText("Корзина пуста")).toBeVisible();
  await cartClick(page, "Вернуть");
  await expect(page.getByRole("status", { name: "Количество", exact: true })).toHaveText("1");
  await cartClick(page, /^Удалить Томаты/);
  await expect(page.getByText("Корзина пуста")).toBeVisible();
  expect(api.errors).toEqual([]);
}

async function acceptChangedOffer(page: Page, request: APIRequestContext) {
  const command = async (value: "change" | "restore") => {
    const response = await request.post("/__e2e/test2/tomatoes", { data: value });
    expect(response.status()).toBe(204);
  };
  await command("restore");
  const api = captureApi(page);
  await openHome(page, api);
  // Settle the product's lazy reviews before starting the cart-only API budget.
  const reviews = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/reviews/public/product-01",
  );
  await page
    .getByRole("link", { name: /Томаты/ })
    .first()
    .click();
  await page
    .getByRole("group", { name: "Фасовки" })
    .getByRole("button", { name: /^250 г ·/ })
    .click();
  await cartClick(page, "Добавить в корзину");
  await cartClick(page, "Добавить одну штуку");
  await reviews;
  try {
    await command("change");
    await openCart(page, api, true);
    const changes = page.getByRole("status").filter({ hasText: "В корзине изменились условия" });
    await expect(changes).toHaveCount(0);
    await expect(page.locator(".c34-products")).toContainText(/52\s000/);
    await expect(page.getByText("Больше нет")).toBeVisible();
    await expect(page.getByRole("button", { name: "Принять изменения" })).toHaveCount(0);
    await expect(changes).toHaveCount(0);
    await expect(page.getByRole("status", { name: "Количество", exact: true })).toHaveText("1");
    expect(api.errors).toEqual([]);
  } finally {
    await command("restore");
  }
}

// Stateful real-API fixture: the existing CI local job owns @home-cart scenarios.
test("@home-cart 15.1: checkout, saved period, profile and regular order", async ({ page }) => {
  await checkRegularOrders(page);
});

test("@home-cart CART-TOPUP: пересчёт доставки и возврат из каталога", checkCartTopup);
