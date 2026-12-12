import { expect, test } from "./test";

test("13.1: buyer can select a smaller personal discount and restore automatic choice", async ({ page }) => {
  let selected: string | null = null;
  let revision = 1;
  await page.route(/\/api\//u, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/cart") {
      if (route.request().method() === "POST") {
        selected = route.request().postDataJSON().personalOfferId;
        revision++;
      }
      return route.fulfill({
        json: {
          revision,
          currency: "VND",
          count: 1,
          itemsMinor: 100000,
          totalMinor: selected ? 95000 : 90000,
          promo: { selectedPersonalId: selected },
          adjustments: [],
          lines: [
            {
              image: null,
              variantId: "sku",
              productId: "product",
              name: "Учебный товар",
              unit: "шт",
              quantity: 1,
              priceMinor: 100000,
              totalMinor: selected ? 95000 : 90000,
              stock: 10,
              available: true,
            },
          ],
        },
      });
    }
    if (path === "/api/cart/personal-offers")
      return route.fulfill({
        json: [500, 1000].map((value) => ({
          id: String(value),
          source: "referral",
          discount: { type: "percent", value },
          scope: { type: "all" },
          minimumMinor: 0,
          expiresAt: null,
          savingsMinor: value === 500 ? 5000 : 10000,
          reason: null,
        })),
      });
    if (path === "/api/cart/promotions") return route.fulfill({ json: [] });
    if (path === "/api/auth/contact")
      return route.fulfill({ json: { phone: null, telegramLinked: true, region: "VN" } });
    if (path === "/api/receiving")
      return route.fulfill({
        json: {
          receiving: { mode: "pickup" },
          pickup: { address: "Магазин" },
          acceptingOrders: true,
          revision: 1,
          savedAddresses: [],
          availability: null,
        },
      });
    if (path === "/api/checkout/summary")
      return route.fulfill({
        json: { currency: "VND", acceptingOrders: true, shortMinor: 0, totalMinor: selected ? 95000 : 90000 },
      });
    return route.continue();
  });
  await page.goto("/cart?shop=test2");
  await page.getByRole("button", { name: "Выбрать предложение" }).click();
  await expect(page.getByRole("radio", { name: "Выгоднее автоматически" })).toBeChecked();
  await expect(page.getByText("Пока нет доступных акций", { exact: true })).toHaveCount(0);
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.screenshot({ path: `test-results/personal-cart-${width}.png`, animations: "disabled" });
  }
  await page.getByRole("radio", { name: /5%/u }).click();
  await expect(page.getByRole("radio", { name: /5%/u })).toBeChecked();
  await page.getByRole("radio", { name: "Выгоднее автоматически" }).click();
  await expect(page.getByRole("radio", { name: "Выгоднее автоматически" })).toBeChecked();
  await test.step("CI-STABLE: one preload recovery preserves the cart and session", async () => {
    const snapshot = await page.evaluate(() =>
      Object.entries(localStorage).filter(([key]) => key.startsWith("korzina/cart/v1/")),
    );
    expect(snapshot).toHaveLength(1);
    const cookies = (await page.context().cookies()).map(({ name, value }) => ({ name, value }));
    const writes: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" && new URL(request.url()).pathname.startsWith("/api/")) writes.push(request.url());
    });
    let navigations = 0;
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) navigations++;
    });
    await Promise.all([
      page.waitForEvent("domcontentloaded"),
      page.evaluate(() => window.dispatchEvent(new Event("vite:preloadError", { cancelable: true }))),
    ]);
    await expect(page.getByText("Учебный товар", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("korzina:preload-reloaded"))).toBe("1");
    expect(
      await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith("korzina/cart/v1/"))),
    ).toEqual(snapshot);
    expect((await page.context().cookies()).map(({ name, value }) => ({ name, value }))).toEqual(cookies);
    expect(await page.evaluate(() => window.dispatchEvent(new Event("vite:preloadError", { cancelable: true })))).toBe(
      true,
    );
    await page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    expect(navigations).toBe(1);
    expect(writes).toEqual([]);
  });
});
