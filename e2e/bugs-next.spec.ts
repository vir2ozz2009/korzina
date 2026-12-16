import { sideBanner, sideEditor } from "./banner-side-fixture";
import { catalogData } from "./favorite-product-data";
import { setup } from "./favorite-product-page";
import { expect, test } from "./test";

test.use({ screenshot: "off" });
test.setTimeout(90_000);

test("BUGS-NEXT А-01–03/17: постоянные входы до признаков, ошибка, гость и возврат", async ({ page }) => {
  await setup(page, "off");
  await page.route(/\/api\/orders(?:\?|$)/, (route) =>
    route.fulfill({ status: 401, json: { error: { code: "UNAUTHORIZED", message: "Войдите в магазин" } } }),
  );
  await page.route(/\/api\/catalog\/live(?:\?|$)/, (route) => route.fulfill({ json: catalogData().offers }));
  let release: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/api\/catalog\/offer-signals(?:\?|$)/, async (route) => {
    await pending;
    await route.fulfill({ status: 503, json: { error: { message: "Не удалось обновить" } } });
  });
  await page.route(/\/api\/favorites(?:\?|$)/, (route) => route.fulfill({ json: { ids: [], revision: 1 } }));
  await page.goto("/?shop=test2");
  const quick = page.getByRole("region", { name: "Быстрые разделы" });
  await expect(quick.getByRole("button")).toHaveText(["Заказы", "Избранное", "Скидки"]);
  await expect(quick.locator("[aria-busy]")).toHaveCount(0);
  release();
  await expect(quick.getByRole("alert")).toBeVisible();
  await quick.getByRole("button", { name: "Заказы", exact: true }).click();
  await expect(page).toHaveURL(/\/orders\?/);
  await expect(page.getByText("Войдите в магазин", { exact: true })).toBeVisible();
  await page.goBack();
  await expect(quick.getByRole("button", { name: "Заказы", exact: true })).toBeFocused();
  await quick.getByRole("button", { name: "Избранное", exact: true }).click();
  await expect(page.getByText("Здесь будут товары, которые вам понравились", { exact: true })).toBeVisible();
  await page.goBack();
  await page.route(/\/api\/catalog\/sales(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        ...catalogData(),
        preferred: {},
        suggestion: null,
        items: [],
        count: 0,
        next: null,
        version: "1",
        validUntil: null,
        offers: { ...catalogData().offers, items: [] },
      },
    }),
  );
  await quick.getByRole("button", { name: "Скидки", exact: true }).click();
  await expect(page.getByText("Сейчас скидок нет", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "В каталог", exact: true }).click();
  await expect(page).toHaveURL(/\/categories\?/);
});

test("BUGS-NEXT А-04/05/18/19: независимые ряды, геометрия и одна ссылка раздела", async ({ page }) => {
  await setup(page);
  let count = 2;
  await page.route(/\/api\/catalog\/live(?:\?|$)/, (route) => route.fulfill({ json: catalogData().offers }));
  await page.route(/\/api\/catalog\/document(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        ...catalogData(),
        hasMaterials: true,
        categories: Array.from({ length: count }, (_, i) => ({
          id: `cat${i}`,
          name: ["Выпечка", "Молочное", "Ягоды"][i % 3],
          parentId: null,
          image: null,
          hasProducts: true,
        })),
        brands: Array.from({ length: count }, (_, i) => ({
          id: `brand${i}`,
          name: `Бренд ${i}`,
          parentId: null,
          image: null,
          hasProducts: true,
        })),
      },
    }),
  );
  await page.route(/\/api\/materials\/home(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        banners: [],
        collections: Array.from({ length: count }, (_, i) => ({
          ...sideBanner(),
          kind: "collections",
          id: `col${i}`,
          title: i ? "К чаю" : "К завтраку",
          text: "",
          photo: null,
        })),
        next: null,
        serverNow: Date.now(),
      },
    }),
  );
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    for (const n of [1, 2, 3, 6, 0]) {
      count = n;
      await page.goto("/?shop=test2");
      await expect(page.getByRole("link", { name: "Все товары", exact: true })).toBeVisible({ timeout: 15000 });
      const rails = page.locator(".home-fitting-rail");
      await expect(rails).toHaveCount(n ? 3 : 0);
      for (const rail of await rails.all()) {
        const result = await rail.evaluate((el) => {
          const items = Array.from(el.children).map((child) => child.getBoundingClientRect());
          const r = el.getBoundingClientRect();
          return {
            fits: el.getAttribute("data-fits"),
            widths: items.map((x) => x.width),
            gaps: [
              items[0].left - r.left,
              ...items.slice(1).map((x, i) => x.left - items[i].right),
              r.right - items.at(-1)!.right,
            ],
            scroll: el.scrollWidth,
            width: el.clientWidth,
          };
        });
        const expectedCard = result.widths[0];
        const fits = n * expectedCard + (n - 1) * 8 <= width - 24 + 0.1;
        await expect(rail).toHaveAttribute("data-fits", String(fits));
        if (fits) expect(Math.max(...result.gaps) - Math.min(...result.gaps)).toBeLessThan(1);
        else {
          expect(result.scroll).toBeGreaterThan(result.width);
          await rail.evaluate((el) => {
            el.scrollLeft = el.scrollWidth;
          });
          expect(
            await rail.evaluate((el) =>
              Math.abs(el.getBoundingClientRect().right - el.lastElementChild!.getBoundingClientRect().right - 12),
            ),
          ).toBeLessThan(1);
        }
      }
    }
  }
  count = 2;
  await page.goto("/?shop=test2");
  for (const [title, path] of [
    ["Категории", "categories"],
    ["Подборки", "collections"],
    ["Товары", "catalog"],
    ["Бренды", "brands"],
  ]) {
    const link = page.getByRole("link", { name: `Все ${title.toLocaleLowerCase("ru")}`, exact: true });
    await expect(link).toHaveCount(1);
    await expect(link.getByRole("heading", { name: title, level: 2 })).toBeVisible();
    for (const target of [link.getByRole("heading"), link.getByText("Все ›", { exact: true })]) {
      await target.click();
      await expect(page).toHaveURL(new RegExp(`/${path}\\?`));
      await page.goBack();
    }
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/${path}\\?`));
    await page.goBack();
  }
});

test("BUGS-NEXT А-06–10/20: палитра, локальный ввод, Авто, виды, save и reload", async ({ page }) => {
  const state = await sideEditor(page);
  let saves = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && /\/banners\//.test(request.url())) saves++;
  });
  await page.goto("/seller/banners?shop=test2&store=test2");
  await page.locator(".row-open").first().click();
  await expect(page).toHaveURL(new RegExp(`/seller/banners/${state.saved().id}`));
  const live = page.locator('[aria-label="Живой вид"]');
  for (const [name, value] of [
    ["Цвет заголовка", "#123abc"],
    ["Цвет короткого текста", "#E5A017"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    const picker = page.getByRole("dialog", { name, exact: true });
    await expect(picker.getByRole("button", { name: "Назад", exact: true })).toHaveCount(0);
    await expect(picker.getByRole("slider")).toHaveCount(2);
    await picker.getByLabel("Код цвета").fill(value);
    await picker.getByRole("button", { name: "Закрыть", exact: true }).click();
  }
  expect(saves).toBe(0);
  await expect(live.locator(".text-title-3")).toHaveCSS("color", "rgb(18, 58, 188)");
  await expect(live.locator(".text-material-banner")).toHaveCSS("color", "rgb(229, 160, 23)");
  await page.getByRole("button", { name: "Цвет заголовка", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Цвет заголовка", exact: true });
  await picker.getByLabel("Код цвета").fill("#12");
  await expect(picker.getByText("Введите цвет в формате #RRGGBB")).toBeVisible();
  await expect(live.locator(".text-title-3")).toHaveCSS("color", "rgb(18, 58, 188)");
  await expect(page.getByRole("button", { name: "Сохранить", exact: true, includeHidden: true })).toBeDisabled();
  await page.evaluate(() => window.history.back());
  await expect(picker).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/seller/banners/${state.saved().id}`));
  await page.getByRole("button", { name: "Цвет заголовка", exact: true }).click();
  await expect(picker.getByLabel("Код цвета")).toHaveValue("#123ABC");
  const pad = picker.getByRole("slider", { name: "Насыщенность и яркость" });
  await pad.focus();
  await page.keyboard.press("PageDown");
  await expect(picker.getByLabel("Код цвета")).toHaveValue("#000000");
  await page.keyboard.press("Home");
  await page.keyboard.press("PageUp");
  await expect(picker.getByLabel("Код цвета")).toHaveValue("#FFFFFF");
  await picker.getByRole("button", { name: "Авто", exact: true }).click();
  await picker.getByRole("button", { name: "Закрыть", exact: true }).click();
  for (const name of ["Только фото", "На весь баннер", "Фото сбоку"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.getByRole("button", { name: "Цвет заголовка", exact: true })).toHaveCount(
      name === "Только фото" ? 0 : 1,
    );
  }
  await expect(live.locator(".text-material-banner")).toHaveCSS("color", "rgb(229, 160, 23)");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect.poll(() => state.saved().textColor).toBe("#E5A017");
  expect(state.saved().titleColor).toBe(null);
  await page.goto(state.url);
  await expect(page.getByRole("button", { name: "Цвет короткого текста", exact: true })).toHaveText("#E5A017");
});
