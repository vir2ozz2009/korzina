import { expect, type Page } from "@playwright/test";
import { cartContract } from "../src/shared/contracts/cart";
import { fillAddressDetails } from "./purchase-address";

export async function verifyBuyerOrderReload(page: Page, number: number) {
  const heading = page.getByRole("heading", { name: `Заказ №${number}`, exact: true });
  await page.getByRole("button", { name: "Открыть заказ", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${number}\\?shop=test2$`));
  await page.reload();
  await expect(heading).toBeVisible();
  await expect(page.getByRole("heading", { name: "Оформлен", exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/b11-shop-reload-390.png", animations: "disabled" });
  await page.goto("/profile?shop=test2");
  await page.getByRole("button", { name: "Заказы", exact: true }).click();
  await expect(page).toHaveURL(/\/orders\?shop=test2$/);
  await page.getByRole("button", { name: new RegExp(`^(?:Открыть заказ №|Заказ №)${number}\\b`) }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${number}\\?shop=test2$`));
  await expect(heading).toBeVisible();
}

export async function verifyOrderCancellation(page: Page, number: number) {
  const activeOrder = page
    .getByRole("region", { name: "Активные заказы" })
    .getByRole("button", { name: new RegExp(`Заказ №${number}\\b`) });
  await expect(activeOrder).toBeVisible();
  await page.screenshot({ path: "test-results/b11-active-order-390.png", animations: "disabled" });
  await activeOrder.click();
  await expect(page.getByRole("heading", { name: "Оформлен", exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/b11-order-390.png", animations: "disabled", fullPage: true });
  await page.getByRole("button", { name: "Отменить заказ", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Отменить заказ", exact: true }).click();
  await expect(page.getByText("Заказ отменён", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(activeOrder).toHaveCount(0);
}

export async function verifyFavoriteCart(page: Page) {
  // The checkout fixture has an unlimited 350 г variant, independent of the stock of other demo products.
  const product = page.locator('a[href^="/p/product-17?"]');
  const tile = page.locator("article").filter({ has: product });
  const removeFavorite = tile.getByRole("button", { name: "Убрать из избранного", exact: true });
  const addFavorite = tile.getByRole("button", { name: "Добавить в избранное", exact: true });
  await expect(addFavorite.or(removeFavorite)).toBeEnabled();
  const wasFavorite = await removeFavorite.isVisible();
  if (wasFavorite) await removeFavorite.click();
  await addFavorite.click();
  await expect(removeFavorite).toBeVisible();
  await page.locator("header").getByRole("button", { name: "Профиль", exact: true }).click();
  await expect(page).toHaveURL(/\/profile(?:\?|$)/u);
  await expect(page.getByRole("heading", { name: "Профиль", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Избранное", exact: true }).click();
  await expect(page).toHaveURL(/\/favorites(?:\?|$)/);
  await expect(removeFavorite).toBeVisible();
  await page.screenshot({ path: "test-results/b12-favorites-390.png", animations: "disabled" });
  await tile.getByRole("button", { name: /^Выбрать фасовку:/ }).click();
  const variants = page.getByRole("dialog", { name: "Выберите фасовку" });
  const pack = variants.locator(".b2-variant-row").filter({ has: page.getByText("350 г", { exact: true }) });
  const added = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/cart" && response.request().method() === "POST",
  );
  await pack.getByRole("button", { name: "Добавить 350 г", exact: true }).click();
  const response = await added;
  expect(response.ok()).toBe(true);
  expect(cartContract.parse(await response.json()).lines).toContainEqual(
    expect.objectContaining({ productId: "product-17", variantId: "sku-20", quantity: 1 }),
  );
  await expect(pack.getByLabel("В корзине", { exact: true })).toHaveText("1");
  await variants.getByRole("button", { name: "Закрыть выбор фасовки", exact: true }).click();
  if (!wasFavorite) {
    await removeFavorite.click();
    await expect(tile).toHaveCount(0);
  }
  await page.getByRole("button", { name: /^Корзина/ }).click();
  await expect(page).toHaveURL(/\/cart/);
  await expect(page.getByRole("button", { name: /Увеличить|Добавить одну штуку/ }).first()).toBeVisible();
}

export async function verifySavedAddress(page: Page, _onMap: boolean) {
  await page.goBack();
  await expect(page).toHaveURL(/\/favorites/);
  await page.goBack();
  await expect(page.getByRole("button", { name: "Заказы", exact: true })).toBeVisible();
  await expect(page.getByText("Заказ отменён", { exact: true })).toBeHidden({ timeout: 8_000 });
  await page.screenshot({ path: "test-results/b13-profile-390.png", animations: "disabled" });
  await page.getByRole("button", { name: "Адреса" }).click();
  await expect(page.getByRole("button", { name: /28 Lê Lợi/ })).toBeVisible();
  await page.getByRole("button", { name: "Добавить адрес", exact: true }).click();
  await page.getByRole("textbox", { name: "Название", exact: true }).fill("Работа");
  await page.getByRole("button", { name: /Адрес доставки/ }).click();
  const entry = page.getByRole("dialog", { name: "Новый адрес" });
  await entry.getByRole("searchbox").fill("улица Ле Лой, 45");
  await entry.getByRole("button", { name: "Сохранить как написано", exact: true }).click();
  const details = page.getByRole("dialog", { name: "Детали адреса" });
  await fillAddressDetails(details, "7");
  await details.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(details).toBeHidden();
  const apartment = page.getByRole("textbox", { name: "Квартира", exact: true });
  const expectedApartment = (await apartment.isVisible()) ? "7" : undefined;
  await fillAddressDetails(page, "7", false);
  const [saved] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/profile/addresses" && response.request().method() === "POST",
    ),
    page.getByRole("button", { name: "Сохранить", exact: true }).click(),
  ]);
  expect(saved.status()).toBe(200);
  await expect(page.getByRole("button", { name: /^Работа/ })).toBeVisible();
  await page.screenshot({ path: "test-results/b13-addresses-390.png", animations: "disabled" });
  await page.getByRole("button", { name: /^Корзина/ }).click();
  await expect(page).toHaveURL(/\/cart/);
  // The saved-address journey uses the same three-item minimum as the purchase fixture.
  for (let quantity = 2; quantity <= 3; quantity++) {
    await page.getByRole("button", { name: "Увеличить количество", exact: true }).click();
    await expect(page.getByLabel("Количество", { exact: true })).toHaveText(String(quantity));
  }
  // Initial time selection writes the cart revision. Let its quote finish before
  // exercising the saved-address command against that revision.
  const quoted = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/quote" && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: /^К оформлению/ }).click();
  const quote = await quoted;
  expect(quote.ok(), await quote.text()).toBe(true);
  await page.getByRole("button", { name: /^Куда привезти/ }).click();
  const chooser = page.getByRole("dialog", { name: "Куда привезти" });
  await expect(chooser).toBeVisible();
  await page.screenshot({ path: "test-results/bl-1-saved-addresses-390.png", animations: "disabled" });
  const selectSaved = async () => {
    const [response] = await Promise.all([
      page.waitForResponse(
        (result) =>
          new URL(result.url()).pathname === "/api/receiving" &&
          result.request().method() === "POST" &&
          result.request().postDataJSON()?.receiving?.address === "улица Ле Лой, 45",
      ),
      chooser.getByRole("button", { name: "улица Ле Лой, 45", exact: true }).click(),
    ]);
    expect(response.ok()).toBe(true);
    const { receiving } = await response.json();
    expect(receiving.address).toBe("улица Ле Лой, 45");
    expect(receiving.apartment).toBe(expectedApartment);
    await expect(chooser).toBeHidden();
    await expect(page.getByRole("dialog", { name: "Ввести адрес вручную" })).toHaveCount(0);
  };
  const current = page.getByRole("button", { name: /улица Ле Лой, 45/ });
  await selectSaved();
  await expect(current).toBeVisible();
  await page.goto("/cart?shop=test2");
  const pickup = page.getByRole("button", { name: "Самовывоз" });
  if ((await pickup.count()) && (await pickup.isEnabled())) {
    await pickup.click();
    await expect(pickup).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Доставка" }).click();
    await page.getByRole("button", { name: /^К оформлению/ }).click();
    await expect(current).toBeVisible();
    const receiving = await (await page.request.get("/api/receiving?shop=test2")).json();
    expect(receiving.receiving).toMatchObject({ address: "улица Ле Лой, 45", apartment: expectedApartment });
  }
}
