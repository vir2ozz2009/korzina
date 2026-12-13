import { catalogData } from "./favorite-product-data";
import { setup } from "./favorite-product-page";
import { expect, test } from "./test";

for (const grouped of [false, true]) {
  test(`Р5-V3: ${grouped ? "список покупок" : "поиск"} — две колонки и переход в товар`, async ({ page }) => {
    await setup(page);
    const catalog = catalogData();
    await page.route(/\/api\/catalog\/(?:search|shopping-search)(?:\?|$)/u, (route) =>
      route.fulfill({
        json: grouped
          ? { ...catalog, groups: [{ term: "Продукты", ids: catalog.items.map((item) => item.id), preferred: {} }] }
          : { ...catalog, count: catalog.items.length, preferred: {}, suggestion: null },
      }),
    );
    await page.goto(`/search?shop=test2&q=${encodeURIComponent(grouped ? "молоко, сыр" : "продукты")}`);
    const tiles = page.locator("article[data-product-name]");
    await expect(tiles).toHaveCount(4);
    const boxes = await tiles.evaluateAll((items) =>
      items.map((item) => {
        const { x, y, width } = item.getBoundingClientRect();
        return { x, y, width };
      }),
    );
    expect(boxes[0].y).toBeCloseTo(boxes[1].y, 0);
    expect(boxes[1].x).toBeGreaterThan(boxes[0].x + boxes[0].width);
    expect(boxes[2].y).toBeGreaterThan(boxes[0].y);
    expect(boxes[2].x).toBeCloseTo(boxes[0].x, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const links = tiles.first().getByRole("link");
    const product = grouped ? links.last() : links.first();
    const href = await product.getAttribute("href");
    await product.click();
    await expect(page).toHaveURL(new RegExp(`/p/${catalog.items[0].id}`));
    expect(new URL(page.url()).searchParams.get("shop")).toBe("test2");
    expect(href).toContain(`/p/${catalog.items[0].id}`);
    await expect(page.getByRole("heading", { name: catalog.items[0].name, exact: true })).toBeVisible();
  });
}
