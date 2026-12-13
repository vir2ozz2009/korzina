import { expect, test } from "./test";

test("13.1: buyer sees personal offers in profile", async ({ page }) => {
  await page.route(/\/api\/profile\/offers(?:\?|$)/u, (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: "offer",
            goal: "next",
            kind: "automatic",
            discount: { type: "percent", value: 1000 },
            scope: { type: "all" },
            minimumMinor: 0,
            expiresAt: null,
            reason: null,
          },
        ],
        nextCursor: null,
      },
    }),
  );
  await page.route(/\/api\/profile\/public-offers(?:\?|$)/u, (route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route(/\/api\/cart(?:\?|$)/u, (route) =>
    route.fulfill({ json: { revision: 0, currency: "VND", lines: [], count: 0, totalMinor: 0, adjustments: [] } }),
  );
  await page.goto("/profile/offers?shop=test2");
  await expect(page.getByText("−10% на продукты", { exact: true })).toBeVisible();
  await expect(page.getByText("На следующий заказ", { exact: true })).toBeVisible();
  await expect(page.getByText("Применится автоматически")).toBeVisible();
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.screenshot({ path: `test-results/buyer-personal-offers-${width}.png`, animations: "disabled" });
  }
});
