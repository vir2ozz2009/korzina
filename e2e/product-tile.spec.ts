import { catalogData, sampleCart } from "./favorite-product-data";
import { setup } from "./favorite-product-page";
import { expect, test } from "./test";

test("14.5t: код фасовок — ошибка, закрытие и повтор без команды", async ({ page }) => {
  const fixture = await setup(page);
  await page.route(/\/api\/catalog\/live(?:\?|$)/u, (route) => route.fulfill({ json: catalogData().offers }));
  const chunk = /(?:\/src\/features\/catalog\/ui\/VariantsSheet\.tsx|\/assets\/VariantsSheet-[^/]+\.js)(?:\?|$)/u;
  await page.route(chunk, (route) => route.abort());
  await page.goto("/?shop=test2");
  const tile = page.locator("article").filter({ hasText: "Гранола с орехами" });
  await tile.getByRole("button", { name: "Выбрать фасовку: Гранола с орехами" }).click();
  const sheet = page.getByRole("dialog", { name: /^(?:Фасовки|Выберите фасовку)$/ });
  await expect(sheet.getByText("Не удалось загрузить фасовки")).toBeVisible();
  await page.unroute(chunk);
  await sheet.getByRole("button", { name: "Повторить", exact: true }).click();
  await expect(sheet.getByRole("button", { name: "Добавить одну штуку" })).toBeVisible();
  expect(fixture.calls.filter((call) => call.path === "/api/cart" && call.body)).toEqual([]);
  await sheet.getByRole("button", { name: /^Закрыть(?: выбор фасовки)?$/, exact: true }).click();
  await expect(tile).toBeVisible();
});

test("14.5t: плитка → фасовки без записи; количество, pending, reload и клавиатура", async ({ page }) => {
  await page.clock.install();
  await setup(page);
  await page.route(/\/api\/catalog\/live(?:\?|$)/u, (route) => route.fulfill({ json: catalogData().offers }));
  let lines: { variantId: string; quantity: number }[] = [];
  const commands: unknown[] = [];
  let revision = 1;
  let release: (() => void) | undefined;
  await page.route(/\/api\/cart(?:\?|$)/u, async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      commands.push(body);
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      lines = body.quantity ? [{ variantId: body.variantId, quantity: body.quantity }] : [];
      revision++;
    }
    await route.fulfill({ json: { ...sampleCart(null, lines), revision } });
  });
  await page.goto("/?shop=test2");
  const tile = page.locator("article").filter({ hasText: "Кефир фермерский" });
  const granola = page.locator("article").filter({ hasText: "Гранола с орехами" });
  await granola.getByRole("button", { name: "Выбрать фасовку: Гранола с орехами" }).click();
  const sheet = page.getByRole("dialog", { name: /^(?:Фасовки|Выберите фасовку)$/ });
  await expect(sheet).toBeVisible();
  expect(commands).toEqual([]);
  await sheet.getByRole("button", { name: /^Закрыть(?: выбор фасовки)?$/, exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await tile.getByRole("button", { name: /^Добавить:/ }).click();
  await expect.poll(() => commands.length).toBe(1);
  await expect(tile.getByRole("button", { name: /^Увеличить:/ })).toBeDisabled();
  await page.clock.runFor(4000);
  await expect(tile.locator("output")).toBeVisible();
  release?.();
  await expect(tile.getByRole("button", { name: /^Увеличить:/ })).toBeEnabled();
  await page.clock.runFor(2000);
  const circle = tile.getByRole("button", { name: /В корзине 1, изменить количество/ });
  await expect(circle).toBeVisible();
  await circle.click();
  expect(commands).toHaveLength(1);
  await tile.getByRole("button", { name: /^Увеличить:/ }).click();
  await expect.poll(() => commands.length).toBe(2);
  release?.();
  await expect(tile.locator("output")).toHaveText("2");
  await page.reload();
  const restored = tile.getByRole("button", { name: /В корзине 2, изменить количество/ });
  await expect(restored).toBeVisible();
  expect(commands).toHaveLength(2);
  await restored.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.clock.runFor(4000);
  await expect(tile.getByRole("button", { name: /^Увеличить:/ })).toBeVisible();
  expect(commands).toEqual([
    { variantId: "k500", quantity: 1, expectedRevision: 1 },
    { variantId: "k500", quantity: 2, expectedRevision: 2 },
  ]);
});

test("14.5t: фиксированная геометрия, полный текст и акцент 320–480 px", async ({ page }) => {
  await page.goto("/dev/kit?shop=test2");
  await page.getByRole("button", { name: "Товары", exact: true }).click();
  const grid = page.locator("#t145-canvas-example");
  await expect(grid).toBeVisible();
  await page.getByRole("button", { name: "Длинные тексты и цены", exact: true }).click();
  for (const width of [320, 360, 390, 412, 480]) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(() =>
        grid.evaluate((element) => {
          const tiles = [...element.querySelectorAll<HTMLElement>("article")];
          const heights = tiles.map((tile) => tile.getBoundingClientRect().height);
          return (
            tiles.every((tile) => {
              const photo = tile.querySelector("[data-product-photo]")?.getBoundingClientRect();
              const name = tile.querySelector(".t145-name");
              if (!photo || !name) return false;
              const meta = tile.querySelector<HTMLElement>(".t145-meta button");
              const price = tile.querySelector<HTMLElement>(".t145-price > span > span");
              return (
                Math.abs(photo.width - photo.height) < 1 &&
                Math.abs(
                  name.getBoundingClientRect().height - 2 * Number.parseFloat(getComputedStyle(name).lineHeight),
                ) < 1 &&
                (!meta ||
                  (meta.scrollWidth <= meta.clientWidth + 1 &&
                    Number.parseFloat(getComputedStyle(meta).fontSize) >= 12)) &&
                (!price || price.getBoundingClientRect().width <= tile.clientWidth - 20 + 1)
              );
            }) && Math.max(...heights) - Math.min(...heights) < 1
          );
        }),
      )
      .toBe(true);
  }
  const vars = { "--primary": "#e8620c", "--primary-foreground": "#ffffff", "--primary-strong": "#be500a" };
  for (const [primary, foreground, expected] of [
    ["#e8620c", "#ffffff", "rgb(232, 98, 12)"],
    ["#1e6b4f", "#ffffff", "rgb(30, 107, 79)"],
    ["#f8c537", "#1a1a1a", "rgb(190, 80, 10)"],
  ]) {
    await page.evaluate(
      (values) => {
        for (const [key, value] of Object.entries(values)) document.documentElement.style.setProperty(key, value);
      },
      { ...vars, "--primary": primary, "--primary-foreground": foreground },
    );
    await expect(grid.locator(".t145-badges > span").first()).toHaveCSS("background-color", expected);
  }
});

test("Блок 2: 6 фасовок, длинный вес, смешанное количество и закрытие на 360/390/412", async ({ page }) => {
  test.setTimeout(60_000);
  const fixture = await setup(page);
  const { products } = await import("./favorite-product-data");
  const catalog = catalogData();
  const variants = Array.from({ length: 6 }, (_, i) => ({
    ...products[0].variants[i === 1 ? 1 : 0],
    id: i === 0 ? "g300" : i === 1 ? "g600" : `extra-${i}`,
    name: i === 0 ? "Гранола с орехами для полезного завтрака · 300 г" : i === 1 ? "600 г" : `${i + 1} кг`,
    stock: i === 5 ? 0 : 3,
    available: i !== 5,
    photoId: null,
    oldPriceMinor: i === 0 ? 120000 : null,
  }));
  await page.route(/\/api\/catalog\/live(?:\?|$)/u, (route) => route.fulfill({ json: catalog.offers }));
  await page.route(/\/api\/catalog\/products\/granola(?:\?|$)/u, (route) =>
    route.fulfill({
      json: {
        ...catalog.items[0],
        variants,
        currency: "RUB",
        catalogVersion: 1,
        brandName: null,
        description: "Полное описание.",
        images: [],
        recommendations: { items: [], offers: [] },
      },
    }),
  );
  let lines: { variantId: string; quantity: number }[] = [],
    revision = 1;
  await page.route(/\/api\/cart(?:\?|$)/u, async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      lines = lines.filter((line) => line.variantId !== body.variantId);
      if (body.quantity) lines.push({ variantId: body.variantId, quantity: body.quantity });
      revision++;
    }
    await route.fulfill({ json: { ...sampleCart(null, lines), revision } });
  });
  await page.goto("/?shop=test2");
  const tile = page.locator("article").filter({ hasText: "Гранола с орехами" });
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    await tile.getByRole("button", { name: "Выбрать фасовку: Гранола с орехами" }).click();
    const popup = page.getByRole("dialog", { name: /^(?:Фасовки|Выберите фасовку)$/ });
    await expect(popup.locator(".b2-variant-row")).toHaveCount(6);
    await expect.poll(async () => (await popup.boundingBox())?.height ?? 0).toBeGreaterThan(100);
    const bounds = await popup.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds?.width).toBeGreaterThan(width * 0.65);
    expect(bounds?.width).toBeLessThan(width * 0.76);
    expect(bounds?.x).toBeGreaterThanOrEqual(0);
    expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(width);
    const geometry = await popup
      .locator(".b2-variant-rows")
      .evaluate((root) => [...root.children].map((row) => row.getBoundingClientRect().height));
    expect(geometry.slice(1)).toEqual([48, 48, 48, 48, 48]);
    const name = popup.locator("strong").first().locator("[aria-hidden=true]");
    await expect(name).toContainText("300 г");
    expect(
      await popup
        .locator("strong")
        .first()
        .evaluate((el) => el.getBoundingClientRect().height),
    ).toBeLessThanOrEqual(32);
    await expect(popup.getByText("Нет", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(popup).toHaveCount(0);
  }
  await tile.getByRole("button", { name: "Выбрать фасовку: Гранола с орехами" }).click();
  const popup = page.getByRole("dialog", { name: /^(?:Фасовки|Выберите фасовку)$/ });
  await popup.getByRole("button", { name: /Добавить Гранола/ }).click();
  await expect(popup.locator("output")).toHaveText("1");
  await popup.getByRole("button", { name: "Добавить одну штуку" }).click();
  await expect(popup.locator("output")).toHaveText("2");
  await popup.getByRole("button", { name: "Добавить 600 г" }).click();
  await expect(popup.locator("output")).toHaveText(["2", "1"]);
  await popup.getByRole("button", { name: /^Закрыть(?: выбор фасовки)?$/ }).click();
  await expect(tile.getByRole("button", { name: "Выбрать фасовку: Гранола с орехами" })).toHaveText("3");
  expect(lines).toEqual([
    { variantId: "g300", quantity: 2 },
    { variantId: "g600", quantity: 1 },
  ]);
  expect(fixture.calls.filter((call) => call.path === "/api/cart" && call.body)).toEqual([]);
});
