import type { PromoOffer, PromoTerms } from "../src/shared/contracts/promo";
import { checkCartRowPrices, exerciseVariantSave } from "./promo-variant-save";
import { expect, type Locator, type Page, test } from "./test";

const draft: PromoOffer = {
  id: "weekend",
  status: "draft",
  revision: 1,
  used: 0,
  orders: 0,
  savingsMinor: 0,
  terms: {
    name: "Скидка к выходным",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    confirmed: false,
    minimumMinor: 40_000,
  },
};
const product = { id: "berry", name: "Голубика свежая" };

async function fixtures(page: Page) {
  const shop = {
    id: "fixture",
    slug: "test2",
    name: "Второй магазин",
    promotions: true,
    timeZone: "Asia/Ho_Chi_Minh",
    permissions: ["catalog"],
  };
  await page.route(/\/api\/seller\/cabinet(?:\?|$)/, (route) =>
    route.fulfill({ json: { telegramId: "fixture", current: shop, shops: [shop] } }),
  );
  const variants = [
    ["125 г", 49_000, 61_250],
    ["250 г", 89_000, 116_000],
  ].map(([name, priceMinor, oldPriceMinor], i) => ({
    id: `berry-${i}`,
    name,
    priceMinor,
    oldPriceMinor,
    stock: 10,
    visible: true,
    salePause: null,
    stockRevision: 1,
    purchased: 0,
    promoStartsAt: Date.UTC(2026, 11, 1),
    promoEndsAt: Date.UTC(2026, 11, 3),
  }));
  const prices = variants.map(({ id: variantId, name: variantName, ...variant }) => ({
    productId: product.id,
    productName: product.name,
    variantId,
    variantName,
    ...variant,
    status: "scheduled",
  }));
  let saved = draft;
  let currency = "VND";
  await page.route(/\/api\/seller\/promotions(?:\/[^?]+)?(?:\?|$)/, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (route.request().method() === "POST") {
      saved = { ...saved, revision: saved.revision + 1, terms: route.request().postDataJSON().terms as PromoTerms };
      return route.fulfill({ json: saved });
    }
    if (pathname.endsWith("/catalog"))
      return route.fulfill({
        json: {
          variants: variants.map((v) => ({ id: v.id, name: v.name, productId: product.id, productName: product.name })),
          categories: [{ id: "berries", name: "Ягоды" }],
        },
      });
    if (pathname.endsWith("/weekend")) return route.fulfill({ json: { ...saved, currency } });
    return route.fulfill({ json: { offers: [saved], prices, currency, nextOffset: null } });
  });
  await page.route(/\/api\/seller\/catalog\/access(?:\?|$)/, (route) =>
    route.fulfill({ json: { currency: "VND", canWrite: true } }),
  );
  await page.route(/\/api\/seller\/catalog\/groups\//, (route) => route.fulfill({ json: { groups: [], revision: 0 } }));
  await page.route(/\/api\/seller\/catalog\/products(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        items: [
          {
            ...product,
            status: "selling",
            revision: 1,
            variantCount: 2,
            priceMinor: 49_000,
            stock: 20,
            salePause: null,
            image: null,
          },
        ],
        revision: 1,
        nextCursor: null,
      },
    }),
  );
  await page.route(/\/api\/seller\/catalog\/products\/berry(?:\?|$)/, (route) => {
    const src = new URL("/assets/catalog/berry-84b15dd4f80f-400.webp", route.request().url()).href;
    return route.fulfill({
      json: {
        ...product,
        status: "selling",
        revision: 1,
        salePause: null,
        description: "",
        ingredients: "",
        storageNotes: "",
        categoryId: null,
        brandId: null,
        recommendations: "auto",
        recommendationIds: [],
        variants,
        photos: [{ id: "berry-photo", image: { src, srcSet: "", original: { src }, width: 400, height: 400 } }],
      },
    });
  });
  return {
    saved: () => saved,
    useRubles: () => {
      currency = "RUB";
    },
  };
}

async function capture(page: Page, dialog: Locator, name: string, width: number, tail = false) {
  await page.evaluate(() => document.fonts.ready);
  const scroll = dialog.locator("div.overflow-y-auto").first();
  await scroll.evaluate((element, bottom) => {
    element.scrollTop = bottom ? element.scrollHeight : 0;
  }, tail);
  await expect.poll(() => dialog.evaluate((elem) => Math.round(elem.getBoundingClientRect().top))).toBe(0);
  expect(await scroll.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
  await page.screenshot({ path: `test-results/promo-301/${name}-${width}-app.png`, animations: "disabled" });
}

for (const width of [360, 390]) {
  test(`12.1 · сверка создания, черновика и предпросмотра, ${width} px`, async ({ page }) => {
    test.setTimeout(70_000); // Field sheets add navigation steps; 390 also verifies recovery after a network failure.
    const state = await fixtures(page);
    await page.setViewportSize({ width, height: 737 });
    const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const form = page.getByRole("dialog", { name: "Скидка от суммы" });
    const saveDraft = async () => {
      const saved = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/api/seller/promotions/weekend" &&
          response.request().method() === "POST" &&
          response.ok(),
      );
      await page
        .getByRole("dialog", { name: "Сводка акции" })
        .getByRole("button", { name: "Сохранить черновик", exact: true })
        .click();
      await saved;
      await expect(form).not.toBeVisible();
    };
    await page.goto("/seller/promotions/weekend?store=test2");
    await click("Изменить условия");
    await expect(form.getByLabel("Способ применения")).toHaveCount(0);
    await page.getByRole("button", { name: "Изменить: Сумма заказа", exact: true }).click();
    const minimum = page.getByRole("textbox", { name: "Сумма заказа", exact: true });
    await expect(minimum).toHaveValue("40000");
    await expect(minimum).toHaveAccessibleDescription("₫");
    await page
      .getByRole("dialog", { name: "Сумма заказа", exact: true })
      .getByRole("button", { name: "Готово", exact: true })
      .click();
    await capture(page, form, "edit-top", width);
    await form.getByRole("button", { name: "+ Только некоторые товары", exact: true }).click();
    const scope = page.getByRole("dialog", { name: "На какие товары", exact: true });
    await scope.getByRole("button", { name: "Категории", exact: true }).click();
    await scope.getByRole("checkbox", { name: "Ягоды", exact: true }).check();
    await scope.getByRole("button", { name: "Готово", exact: true }).click();
    await form.getByRole("button", { name: "+ Срок", exact: true }).click();
    await page.getByLabel("По включительно", { exact: true }).fill("2026-12-31");
    await page
      .getByRole("dialog", { name: "Когда действует", exact: true })
      .getByRole("button", { name: "Готово", exact: true })
      .click();
    await form.getByRole("button", { name: /Проверить и (опубликовать|сохранить)/ }).click();
    await saveDraft();
    expect(state.saved().terms.scope).toEqual({ type: "categories", ids: ["berries"] });
    expect(state.saved().terms.throughDate).toBe("2026-12-31");
    state.useRubles();
    await page.reload();
    await click("Изменить условия");
    await form.getByRole("button", { name: "Изменить: Выгода", exact: true }).click();
    const benefit = page.getByRole("dialog", { name: "Выгода", exact: true });
    await benefit.getByRole("button", { name: "Сумма", exact: true }).click();
    const fixed = benefit.getByRole("textbox", { name: "Скидка", exact: true });
    await fixed.fill("12,34");
    await expect(fixed).toBeFocused();
    await expect(fixed).toHaveAccessibleDescription("₽");
    await benefit.getByRole("button", { name: "Готово", exact: true }).click();
    await form.getByRole("button", { name: /Проверить и (опубликовать|сохранить)/ }).click();
    await saveDraft();
    expect(state.saved().terms.discount).toEqual({ type: "fixed", value: 1234 });

    await page.goto("/seller/promotions?store=test2");
    await page.getByRole("tab", { name: "Все", exact: true }).click();
    await page
      .locator('[data-mechanic="price"]')
      .getByRole("button", { name: "Цена по акции на товар", exact: true })
      .click();
    await page.getByRole("button", { name: /Голубика свежая 125 г/ }).click();
    await click("Как увидит покупатель");
    const preview = page.getByRole("dialog", { name: "Как увидит покупатель" });
    const photo = preview.locator("img");
    await expect(photo).toHaveCount(3);
    await expect
      .poll(() =>
        photo.evaluateAll((items: HTMLImageElement[]) => items.every((item) => item.complete && item.naturalWidth > 0)),
      )
      .toBe(true);
    await expect(preview.getByText(product.name, { exact: true })).toHaveCount(4);
    await expect(preview.getByText("125 г", { exact: true })).toHaveCount(4);
    const price = preview.getByText(/49\D000/).first();
    await expect(price).toBeVisible();
    await preview.getByRole("combobox", { name: "Когда смотрит покупатель" }).selectOption("before");
    await expect(preview.getByText(/49\D000/)).toHaveCount(1);
    await preview.getByRole("combobox", { name: "Когда смотрит покупатель" }).selectOption("after");
    await expect(preview.getByText(/49\D000/)).toHaveCount(1);
    await preview.getByRole("combobox", { name: "Когда смотрит покупатель" }).selectOption("during");
    await expect(price).toBeVisible();
    await checkCartRowPrices(preview, /61\D250/, /49\D000/);
    await capture(page, preview, "preview-top", width);
    await capture(page, preview, "preview-bottom", width, true);
    await preview.getByRole("button", { name: "Изменить" }).click();
    await expect(preview).not.toBeVisible();
    await page.goto("/seller/products?store=test2");
    await page.getByRole("button", { name: "Открыть товар: Голубика свежая", exact: true }).click();
    await page.getByRole("button", { name: /^250 г/ }).click();
    await click("Как увидит покупатель");
    // A narrow tile may hide the old price; the full product and cart keep both prices.
    const productPreview = preview.getByRole("heading", { name: "Карточка товара", exact: true }).locator("..");
    await expect(productPreview.getByText(/89\D000/)).toBeVisible();
    await expect(productPreview.getByText(/116\D000/)).toBeVisible();
    await checkCartRowPrices(preview, /116\D000/, /89\D000/);
    if (width === 390) {
      await preview.getByRole("button", { name: "Изменить" }).click();
      await page.getByLabel("Цена со скидкой", { exact: true }).fill("88000");
      await click("Как увидит покупатель");
      await exerciseVariantSave(page, preview);
    }
  });
}
