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
  await tile.getByRole("button", { name: /изменить количество/ }).click();
  await tile.getByRole("button", { name: /2 фасовки/ }).click();
  const sheet = page.getByRole("dialog", { name: "Выберите фасовку" });
  await expect(sheet.getByText("Не удалось загрузить фасовки")).toBeVisible();
  await page.unroute(chunk);
  await sheet.getByRole("button", { name: "Повторить", exact: true }).click();
  await expect(sheet.getByRole("button", { name: "Добавить одну штуку" })).toBeVisible();
  expect(fixture.calls.filter((call) => call.path === "/api/cart" && call.body)).toEqual([]);
  await sheet.getByRole("button", { name: "Закрыть", exact: true }).click();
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
  await granola.getByRole("button", { name: /^Добавить:/ }).click();
  const sheet = page.getByRole("dialog", { name: "Выберите фасовку" });
  await expect(sheet).toBeVisible();
  expect(commands).toEqual([]);
  await sheet.getByRole("button", { name: "Закрыть", exact: true }).click();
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
