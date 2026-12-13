import { type Browser, expect } from "@playwright/test";
import type { BuyerOrder } from "../src/shared/contracts/buyer-order";
import type { Cart } from "../src/shared/contracts/cart";
import type { CatalogOffer, CatalogTile } from "../src/shared/contracts/catalog";
import { formatMinor } from "../src/shared/money";
import { placePickup } from "./seller-orders";

export async function checkBuyerCompositionPicker(browser: Browser, baseURL: string) {
  const buyer = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: { "CF-Connecting-IP": "192.0.2.155" },
  });
  const seller = await browser.newContext({ baseURL, extraHTTPHeaders: { "CF-Connecting-IP": "192.0.2.156" } });
  const setup = "/__e2e/test2/workday";
  const command = () => ({ "Idempotency-Key": crypto.randomUUID() });
  let number: number | undefined;
  try {
    await buyer.request.get("/api/shop?shop=test2");
    expect((await buyer.request.post("/__e2e/test2/buyer")).status()).toBe(204);
    expect((await seller.request.post("/__e2e/test2/seller")).status()).toBe(204);
    expect((await seller.request.post(setup, { data: "setup" })).status()).toBe(204);
    const original = await placePickup(buyer.request, false);
    number = original.number;
    const cart = (await (await buyer.request.get("/api/cart?shop=test2")).json()) as Cart;
    expect(
      (
        await buyer.request.post("/api/cart?shop=test2", {
          data: { variantId: "sku-25", quantity: 1, expectedRevision: cart.revision },
          headers: command(),
        })
      ).ok(),
    ).toBe(true);
    const before = (await (await buyer.request.get("/api/cart?shop=test2")).json()) as Cart;
    const catalogDocument = (await (await buyer.request.get("/api/catalog/document?shop=test2&limit=16")).json()) as {
      items: CatalogTile[];
    };
    const ids = catalogDocument.items.flatMap((product) => product.variants.map((variant) => variant.id));
    const live = (await (await buyer.request.get(`/api/catalog/live?shop=test2&ids=${ids.join(",")}`)).json()) as {
      items: CatalogOffer[];
    };
    const available = (variant: CatalogTile["variants"][number]) =>
      live.items.find(
        (offer) => offer.id === variant.id && offer.available && (offer.stock === null || offer.stock > 0),
      );
    const product = catalogDocument.items.find(
      (product) =>
        !product.variants.some((variant) => original.lines.some((line) => line.variantId === variant.id)) &&
        product.variants.filter(available).length >= 2 &&
        new Set(
          product.variants
            .filter(available)
            .slice(0, 2)
            .map((variant) => available(variant)?.oldPriceMinor ?? available(variant)?.priceMinor),
        ).size === 2 &&
        product.variants
          .filter(available)
          .slice(0, 2)
          .reduce((sum, variant) => {
            const offer = available(variant);
            return sum + (offer?.oldPriceMinor ?? offer?.priceMinor ?? 0);
          }, 0) >= (original.minimumMinor ?? 0),
    );
    if (!product) throw new Error("Нужен товар с двумя доступными фасовками");
    const variants = product.variants.filter(available).slice(0, 2);
    const page = await buyer.newPage();
    await page.goto(`/orders/${number}?shop=test2`);
    await page.getByRole("button", { name: "Изменить заказ", exact: true }).click();
    await page.getByRole("button", { name: "Добавить товары", exact: true }).click();
    await page.getByRole("searchbox").fill(product.name);
    const tile = page.locator("article").filter({ hasText: product.name });
    await expect(tile).toHaveCount(1);
    await tile.getByRole("button", { name: /\d+ фасовк/ }).click();
    const sheet = page.getByRole("dialog", { name: "Выберите фасовку", exact: true });
    for (const variant of variants) {
      const offer = available(variant);
      if (!offer) throw new Error("Фасовка больше недоступна");
      const priceMinor = offer.oldPriceMinor ?? offer.priceMinor;
      if (priceMinor === null) throw new Error("У доступной фасовки нет цены");
      const amount = formatMinor(priceMinor, original.currency);
      const row = sheet.locator("div.rounded-lg").filter({ has: page.getByText(amount, { exact: true }) });
      await expect(row).toHaveCount(1);
      await row.getByRole("button", { name: "Добавить в корзину", exact: true }).click();
    }
    await sheet.getByRole("button", { name: "К товарам", exact: true }).click();
    for (const width of [360, 390, 412]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await page.getByRole("button", { name: "К составу заказа · +2", exact: true }).click();
    await expect(page.getByText("Новые товары — по текущей цене, без скидок и баллов", { exact: true })).toHaveCount(1);
    const originalRow = page.locator(".c34-product-wrap", { hasText: original.lines[0].name });
    for (let quantity = original.lines[0].quantity; quantity > 1; quantity--) {
      await originalRow.getByRole("button", { name: "Уменьшить количество", exact: true }).click();
      await expect(originalRow.getByRole("status", { name: "Количество", exact: true })).toHaveText(
        String(quantity - 1),
      );
    }
    const remove = page.getByRole("button", { name: `Удалить ${original.lines[0].name}`, exact: true });
    await expect(remove).toBeEnabled();
    await remove.click();
    await expect(originalRow).toHaveCount(0);
    const save = page.getByRole("button", { name: "Сохранить изменения", exact: true });
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page).toHaveURL(new RegExp(`/orders/${number}\\?`));
    const updated = (await (await buyer.request.get(`/api/orders/${number}?shop=test2`)).json()) as BuyerOrder;
    expect(new Set(updated.lines.map((line) => line.variantId)).size).toBe(updated.lines.length);
    for (const variant of variants)
      expect(updated.lines.find((line) => line.variantId === variant.id)?.quantity).toBe(1);
    expect(updated.number).toBe(original.number);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const after = (await (await buyer.request.get("/api/cart?shop=test2")).json()) as Cart;
    expect(after.lines.map((line) => [line.variantId, line.quantity])).toEqual(
      before.lines.map((line) => [line.variantId, line.quantity]),
    );
  } finally {
    if (number) {
      const current = (await (await buyer.request.get(`/api/orders/${number}?shop=test2`)).json()) as BuyerOrder;
      if (current.canCancel)
        await buyer.request.post(`/api/orders/${number}/cancel?shop=test2`, {
          data: { expectedVersion: current.version },
          headers: command(),
        });
    }
    await seller.request.post(setup, { data: "restore" });
    await Promise.all([buyer.close(), seller.close()]);
  }
}
