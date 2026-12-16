import { catalogData, products } from "./favorite-product-data";
import { setup } from "./favorite-product-page";
import { expect, test } from "./test";

test("Блок 2: нажатие фасовок без окантовки, клавиатурный фокус сохранён", async ({ page }) => {
  await setup(page);
  await page.route(/\/api\/catalog\/live(?:\?|$)/u, (route) => route.fulfill({ json: catalogData().offers }));
  let loadProduct = () => {};
  const productReady = new Promise<void>((resolve) => {
    loadProduct = resolve;
  });
  await page.route(/\/api\/catalog\/products\/granola(?:\?|$)/u, async (route) => {
    await productReady;
    await route.fallback();
  });
  await page.goto("/?shop=test2");
  const trigger = page.getByRole("button", { name: "Выбрать фасовку: Гранола с орехами" });
  await trigger.click();
  const close = page.getByRole("button", { name: /^Закрыть(?: выбор фасовки)?$/ });
  const dialog = page.getByRole("dialog", { name: /^(?:Фасовки|Выберите фасовку)$/ });
  await expect(dialog.locator("[aria-busy=true]")).toBeVisible();
  await expect(close).toBeFocused();
  loadProduct();
  await expect(dialog.getByRole("button", { name: "Добавить 600 г" })).toBeVisible();
  await expect(close).toBeFocused();
  await expect(close).toHaveCSS("outline-style", "none");
  await close.click();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Enter");
  await expect(close).toBeVisible();
  await expect(close).toBeFocused();
  await expect(close).not.toHaveCSS("outline-style", "none");
  await page.keyboard.press("Tab");
  await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.activeElement as Element).outlineStyle))
    .not.toBe("none");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).not.toHaveCSS("outline-style", "none");
  await trigger.click();
  await expect(close).toBeFocused();
  await page.mouse.click(1, 1);
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(close).toBeFocused();
  await page.goBack();
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("Блок 2: фасовки карточки прокручиваются горизонтально внутри экрана", async ({ page }) => {
  await setup(page);
  const catalog = catalogData();
  await page.route(/\/api\/catalog\/live(?:\?|$)/u, (route) => route.fulfill({ json: catalog.offers }));
  await page.route(/\/api\/catalog\/products\/granola(?:\?|$)/u, (route) =>
    route.fulfill({
      json: {
        ...catalog.items[0],
        currency: "RUB",
        catalogVersion: 1,
        brandName: null,
        description: "Полное описание.",
        images: [],
        recommendations: { items: [], offers: [] },
        variants: Array.from({ length: 6 }, (_, i) => ({
          ...products[0].variants[0],
          id: i ? `pack-${i}` : "g300",
          name: `${i + 1} × 300 г`,
          photoId: null,
          oldPriceMinor: null,
        })),
      },
    }),
  );
  await page.goto("/p/granola?shop=test2");
  const rail = page.getByRole("group", { name: "Фасовки", exact: true });
  await expect(rail.getByRole("button")).toHaveCount(6);
  expect(await rail.evaluate((el) => el.clientWidth)).toBeLessThanOrEqual(390);
  expect(await rail.evaluate((el) => el.scrollWidth)).toBeGreaterThan(390);
  await rail.hover();
  await page.mouse.wheel(280, 0);
  await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  await rail.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
  });
  await expect(rail.getByRole("button").last()).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("Р5-V1: фасовки и крестик остаются у товара при жесте прокрутки фона, закрытие восстанавливает страницу", async ({
  page,
}) => {
  await setup(page);
  await page.route(/\/api\/catalog\/live(?:\?|$)/u, (route) => route.fulfill({ json: catalogData().offers }));
  await page.goto("/?shop=test2");
  await page.addStyleTag({ content: "body{min-height:2200px}" });
  const trigger = page.getByRole("button", { name: "Выбрать фасовку: Гранола с орехами" });
  await trigger.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: /^(?:Фасовки|Выберите фасовку)$/ });
  const close = page.getByRole("button", { name: /^Закрыть(?: выбор фасовки)?$/ });
  await expect(dialog).toBeVisible();
  const origin = await trigger.boundingBox();
  await page.mouse.move(388, 600);
  await page.mouse.wheel(0, 300);
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  const current = await trigger.boundingBox(),
    cross = await close.boundingBox();
  expect(Math.abs((current?.y ?? -999) - (origin?.y ?? 999))).toBeLessThanOrEqual(2);
  expect(Math.abs((cross?.y ?? -999) - (current?.y ?? 999))).toBeLessThanOrEqual(2);
  await close.click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
});
