import { expect, type Page, test } from "@playwright/test";
import { checkContent } from "./content";
import { cartClick } from "./home-cart";
import { expectCategoryFrames, expectSquarePhotos } from "./photo-frames";

async function checkWidths(page: Page, screen?: "home" | "product") {
  if (screen) await checkContent(page, screen);
  for (const width of [360, 412]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    if (screen) await checkContent(page, screen);
    const overflow = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth > innerWidth,
      text: Array.from(document.querySelectorAll<HTMLElement>("body *"))
        .filter((el) =>
          Array.from(el.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()),
        )
        .filter(
          (el) =>
            el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === "visible",
        )
        .map((el) => el.textContent?.trim().slice(0, 80)),
    }));
    expect(overflow, `${width}px`).toEqual({ page: false, text: [] });
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

test("витрина своего магазина → фасовка/корзина → товар → шторка → назад", async ({ page, request, baseURL }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.startsWith("/api/") && response.status() >= 400)
      errors.push(`API ${response.status()}: ${response.url()}`);
  });
  const defaultSlug = new URL(baseURL ?? "http://localhost").hostname === "demo.korzina.app" ? "lavka" : "test2";
  for (const [query, slug] of [
    ["?shop=lavka", "lavka"],
    ["?shop=test2", "test2"],
    ["", defaultSlug],
  ] as const) {
    const response = await request.get(`/api/shop${query}`);
    expect(response.ok()).toBe(true);
    const shop = await response.json();
    expect(shop.slug).toBe(slug);
    await page.goto(`/${query}`);
    expect(JSON.parse((await page.locator("#shop-context").textContent()) ?? "null")).toMatchObject({
      id: shop.id,
      slug,
    });
  }
  await page.goto("/?shop=test2");
  await page.locator("article").first().waitFor();
  if (process.env.E2E_BASE_URL) await page.screenshot({ path: "test-results/demo-home.png" });
  await checkWidths(page, "home");
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect
    .poll(() =>
      page
        .locator("header")
        .first()
        .evaluate((header) => header.getBoundingClientRect().top),
    )
    .toBeLessThan(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  const first = page.locator("article").first();
  await first.getByRole("button", { name: "Выбрать фасовку" }).click();
  const variants = page.getByRole("dialog", { name: "Выберите фасовку" });
  // Remote preview can spend several seconds on the first deferred chunks.
  await expect(variants).toBeVisible({ timeout: 10_000 });
  let releaseFirst = () => {};
  const held = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  const revisions: number[] = [];
  await page.route("**/api/cart?**", async (route) => {
    if (route.request().method() === "POST") {
      revisions.push(route.request().postDataJSON().expectedRevision);
      if (revisions.length === 1) await held;
    }
    await route.continue();
  });
  // This variant has room for the later quantity changes even when demo stock is low on the first pack.
  const tomatoPack = variants.locator("div.rounded-lg").filter({ has: page.getByText("500 г", { exact: true }) });
  await tomatoPack.getByRole("button", { name: "Добавить в корзину", exact: true }).click();
  await expect.poll(() => revisions.length).toBe(1);
  await page.goBack();
  await expect(variants).toHaveCount(0);
  const second = page.locator("article").nth(1);
  // A slow change of the first product must not disable another tile.
  await second.getByRole("button", { name: "Выбрать фасовку" }).click();
  await variants.getByRole("button", { name: "Добавить в корзину" }).first().click();
  await expect(variants.locator('[aria-busy="true"]')).toHaveCount(1);
  expect(revisions).toEqual([0]);
  releaseFirst();
  await expect(variants.getByLabel("В корзине", { exact: true })).toHaveText("1");
  expect(revisions).toEqual([0, 1]);
  await page.goBack();
  await expect(variants).toHaveCount(0);
  await expect(second.getByLabel("В корзине", { exact: true })).toHaveText("1");
  await expect(page.getByRole("button", { name: /^Корзина/ })).toBeVisible();
  await expect(first.getByLabel("В корзине", { exact: true })).toHaveText("1");
  const link = page.locator('a[href^="/p/"]').nth(6);
  await link.scrollIntoViewIfNeeded();
  const scroll = await page.evaluate(() => window.scrollY);
  const href = await link.getAttribute("href");
  if (!href) throw new Error("Missing product link");
  const productPath = new URL(href, page.url()).pathname;
  await link.click();
  await expect(page).toHaveURL((url) => url.pathname === productPath && url.searchParams.get("shop") === "test2");
  await checkWidths(page, "product");
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect
    .poll(() =>
      page
        .locator("header")
        .first()
        .evaluate((header) => header.getBoundingClientRect().top),
    )
    .toBeCloseTo(0, 0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("button", { name: /Открыть фото 1:/ }).click();
  await expect(page.getByRole("dialog").locator("img")).toHaveCSS("object-fit", "contain");
  await page.getByRole("button", { name: "Увеличить фото" }).click();
  await page.getByRole("button", { name: "Закрыть фото" }).click();
  await page.getByRole("link", { name: "Подробнее о товаре" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/?\?shop=test2$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(scroll, 0);
  await expect(first.getByLabel("В корзине", { exact: true })).toHaveText("1");
  await page.getByRole("button", { name: /^Корзина/ }).click();
  const tomato = page.getByRole("listitem").filter({ hasText: "Томаты на ветке" });
  await expectSquarePhotos(tomato.locator("[data-product-photo]"));
  const quantity = tomato.getByLabel("Количество", { exact: true });
  await expect(quantity).toHaveText("1");
  await cartClick(page, "Увеличить количество", tomato);
  await expect(quantity).toHaveText("2");
  await cartClick(page, "Уменьшить количество", tomato);
  await expect(tomato.getByRole("button", { name: "Увеличить количество" })).toBeEnabled();
  await expect(quantity).toHaveText("1");

  let finishCheck: () => void = () => {};
  const holdCheck = new Promise<void>((resolve) => {
    finishCheck = resolve;
  });
  await page.route("**/api/cart?shop=test2", async (route) => {
    if (route.request().method() === "GET") await holdCheck;
    await route.continue();
  });
  try {
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByText("Проверяем корзину…")).toBeVisible();
    await expect(quantity).toHaveText("1");
    await expect(tomato.getByRole("button", { name: "Увеличить количество" })).toBeDisabled();
  } finally {
    finishCheck();
  }
  await expect(tomato.getByRole("button", { name: "Увеличить количество" })).toBeEnabled();
  await page.screenshot({ path: "test-results/cart-390.png", animations: "disabled" });
  await page.getByRole("button", { name: /Удалить Томаты/ }).click();
  await page.getByRole("button", { name: /Удалить Голубика/ }).click();
  await expect(page.getByText("Корзина пуста")).toBeVisible();
  await page.goto("/dev/kit?shop=test2");
  await page.getByRole("button", { name: "Товары", exact: true }).click();
  await checkWidths(page);
  const mosaic = page.getByRole("region", { name: "Мозаика категорий" });
  await mosaic.getByRole("button", { name: "Мозаика: 1×2, 2×2" }).click();
  await mosaic
    .locator("[data-size] > span")
    .first()
    .evaluate((title) => {
      title.textContent = "Очень длинное название категории со свежей выпечкой и молочными продуктами";
    });
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    await expectCategoryFrames(mosaic.getByRole("navigation", { name: "Категории" }), ["1x1", "2x1", "1x2", "2x2"]);
    await mosaic.screenshot({ path: `test-results/category-four-sizes-${width}.png`, animations: "disabled" });
    // The rail is horizontal: a section screenshot cannot show every tile.
    for (const [index, tile] of (await mosaic.locator("a[data-size]").all()).entries()) {
      await tile.evaluate((element) =>
        element.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }),
      );
      await tile
        .locator("img")
        .evaluateAll((images) => Promise.all(images.map((image) => (image as HTMLImageElement).decode())));
      await expect(tile).toBeInViewport({ ratio: 0.99 });
      await tile.screenshot({ path: `test-results/category-kit-${width}-${index}.png`, animations: "disabled" });
    }
  }
  await expectSquarePhotos(page.locator("#kit-product-rows [data-product-photo]"));
  await page.getByRole("button", { name: "Шаблоны", exact: true }).click();
  await page.getByRole("button", { name: "form", exact: true }).click();
  await page.getByLabel("Название магазина").fill("Изменённое название");
  await page.getByRole("link", { name: "Korzina — главная", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: "Выйти без сохранения?" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Отмена" }).click();
  await expect(page).toHaveURL(/\/dev\/kit/);
  await page.getByRole("link", { name: "Korzina — главная", exact: true }).click();
  await confirm.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(page).toHaveURL(/\/?\?shop=test2$/);
  await page.goto("/dev/kit?shop=test2");
  await page.getByRole("button", { name: "Ввод", exact: true }).click();
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "lazy.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7\nfixture\n") });
  await expect(page.getByRole("button", { name: "Удалить lazy.pdf" })).toBeVisible();
  expect(errors).toEqual([]);
});
