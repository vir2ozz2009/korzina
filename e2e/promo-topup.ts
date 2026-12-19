import { freshPage } from "./fresh-page";
import { type APIRequestContext, type Browser, expect, type Page } from "./test";

export async function checkCartTopup({ browser, baseURL }: { browser: Browser; baseURL?: string }) {
  if (!baseURL || new URL(baseURL).hostname !== "127.0.0.1") throw new Error("CART-TOPUP требует локальный Worker");
  await freshPage(browser, baseURL, (buyer) =>
    freshPage(browser, baseURL, (seller) => topupJourney(buyer, seller.request)),
  );
}

async function topupJourney(page: Page, seller: APIRequestContext) {
  const shop = "?shop=test2&store=test2";
  const promo = `/api/seller/promotions${shop}`;
  const command = () => ({ "Idempotency-Key": crypto.randomUUID() });
  let offer: { id: string; revision: number } | undefined;
  try {
    expect((await seller.post("/__e2e/test2/seller")).status()).toBe(204);
    const terms = {
      name: "Учебный добор по коду",
      kind: "code",
      code: "CTLOCAL01",
      confirmed: false,
      delivery: true,
      scope: { type: "all" },
      discount: { type: "fixed", value: 0 },
      minimumMinor: 199000,
    };
    const { offers } = await (await seller.get(promo)).json();
    const existing = offers.find((row: { terms: { name: string } }) => row.terms.name === terms.name);
    const published = await seller.post(existing ? `/api/seller/promotions/${existing.id}${shop}` : promo, {
      headers: command(),
      data: { action: existing ? "enable" : "publish", revision: existing?.revision ?? 0, ...(!existing && { terms }) },
    });
    expect(published.ok(), await published.text()).toBe(true);
    offer = await published.json();
    await page.goto("/p/product-01?shop=test2&variant=sku-03");
    const added = page.waitForResponse(
      (response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/cart",
    );
    await page.getByRole("button", { name: "Добавить в корзину", exact: true }).click();
    const confirmed = await added;
    expect(confirmed.ok(), await confirmed.text()).toBe(true);
    await expect(page.getByRole("button", { name: /^Корзина/ })).toHaveText(/149\s*000/);
    const initial = await confirmed.json();
    const delivery = await page.request.post("/api/receiving?shop=test2", {
      data: {
        receiving: { mode: "delivery", address: "Лесная, 12", apartment: "1" },
        expectedRevision: initial.revision,
        complete: true,
      },
    });
    expect(delivery.ok(), await delivery.text()).toBe(true);
    await page.getByRole("button", { name: /^Корзина/ }).click();
    await page.getByRole("textbox", { name: "Промокод" }).fill(terms.code);
    await page.getByRole("button", { name: "Применить", exact: true }).click();
    const rail = page.locator(".ct-rail");
    const title = page.locator(".ct-goal");
    const all = page.getByRole("link", { name: "Все товары", exact: true });
    await expect(all).toBeEnabled();
    await expect(title).toHaveText(/50\s*000/);
    const codeMinimum = page.getByText(/До бесплатной доставки по коду ещё 50\s*000/);
    await expect(codeMinimum).toBeHidden();

    const topup = "**/api/checkout/topup?*";
    await page.route(topup, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), products: [] } });
    });
    await Promise.all([page.waitForResponse(topup), page.reload()]);
    await expect(page.locator(".ct-skeleton")).toHaveCount(0);
    await expect(codeMinimum).toBeVisible();
    await expect(title).toHaveCount(0);
    await expect(all).toHaveCount(0);
    await page.unroute(topup);
    await page.reload();
    await expect(all).toBeEnabled();
    await expect(codeMinimum).toBeHidden();
    const order = await rail.locator(".ct-mini-name").allTextContents();
    expect(order.length).toBeGreaterThan(4);
    await rail.evaluate((node) => {
      node.scrollLeft = 210;
    });
    await all.click();
    await expect(page).toHaveURL(/\/catalog/);
    await page.getByRole("button", { name: /^Корзина/ }).click();
    await expect(rail.locator(".ct-mini-name").first()).toHaveText(order[0]);
    await expect.poll(() => rail.evaluate((node) => node.scrollLeft)).toBeGreaterThan(120);
    await rail
      .getByRole("button", { name: /^Выбрать фасовку/ })
      .first()
      .click();
    const picker = page.getByRole("dialog", { name: "Выберите фасовку" });
    await expect(picker.locator(".b2-variant-row").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
    await rail.getByRole("button", { name: "Выбрать фасовку: Голубика свежая" }).click();
    await picker
      .locator(".b2-variant-row")
      .filter({ hasText: /49\s*000/ })
      .getByRole("button", { name: /^Добавить/ })
      .click();
    await expect(title).toHaveText(/1\s*000/);
    await page.keyboard.press("Escape");
    await rail.getByRole("button", { name: "Добавить Огурцы хрустящие" }).click();
    await expect(title).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Итог заказа" })).toContainText("Бесплатно");
  } finally {
    if (offer) {
      const disabled = await seller.post(`/api/seller/promotions/${offer.id}${shop}`, {
        headers: command(),
        data: { action: "disable", revision: offer.revision },
      });
      expect(disabled.ok()).toBe(true);
    }
  }
}
