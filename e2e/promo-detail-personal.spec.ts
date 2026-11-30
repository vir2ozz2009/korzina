import { expect, test } from "@playwright/test";

for (const orders of [true, false]) {
  test(`13.1: personal offer detail shows its terms and respects orders permission (${orders})`, async ({ page }) => {
    const shop = {
      id: "fixture",
      slug: "test2",
      name: "Учебный магазин",
      status: "active",
      role: orders ? "owner" : "employee",
      teamRole: "manager",
      promotions: true,
      permissions: orders ? ["orders", "payments"] : [],
      timeZone: "Asia/Ho_Chi_Minh",
      storefrontUrl: "/?shop=test2",
    };
    await page.route(/\/api\/seller\//u, async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/seller/cabinet")
        return route.fulfill({ json: { telegramId: "fixture", current: shop, shops: [shop] } });
      if (path === "/api/seller/personal-offers/offer")
        return route.fulfill({
          json: {
            id: "offer",
            recipientId: "ref",
            recipientName: "Анна",
            revision: 2,
            goal: "next",
            status: "active",
            usedCount: 2,
            expiresAt: null,
            batchId: null,
            currency: "VND",
            scopeNames: ["Молоко · 1 л"],
            allowedActions: { revoke: true },
            terms: {
              kind: "code",
              code: "HELLO10",
              discount: { type: "fixed", value: 5000 },
              scope: { type: "variants", ids: ["v1"] },
              minimumMinor: 100000,
            },
          },
        });
      if (path === "/api/seller/personal-offers/offer/events")
        return route.fulfill({
          json: {
            items: [
              {
                id: "event",
                type: "used",
                occurredAt: 1795924800000,
                actorLabel: "Система",
                offerRevision: 1,
                ...(orders && { orderRef: 123, orderTotalMinor: 49000, orderCurrency: "VND" }),
              },
            ],
            nextCursor: null,
          },
        });
      return route.fulfill({ json: {} });
    });
    await page.goto("/seller/personal-offers/offer?store=test2");
    await expect(page.getByText("Анна", { exact: true })).toBeVisible();
    await expect(page.getByText(/5\s*000/u).first()).toBeVisible();
    await expect(page.getByText("Действует", { exact: true })).toBeVisible();
    await expect(page.getByText("Использований", { exact: true }).locator("..")).toContainText("2");
    await expect(page.getByText(/100\s*000/u)).toBeVisible();
    await expect(page.getByText(/Молоко · 1 л/u).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Скопировать код" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Анна", exact: true })).toHaveCount(orders ? 1 : 0);
    await expect(page.getByRole("button", { name: /Заказ №123/u })).toHaveCount(orders ? 1 : 0);
    await expect(page.getByText(/Версия 1/u)).toBeVisible();
    await expect(page.getByText(/49\s*000/u)).toHaveCount(orders ? 1 : 0);
  });
}

test("13.1: the issued automatic offer detail at 390 px", async ({ page }, testInfo) => {
  const shop = {
    id: "fixture",
    slug: "test2",
    name: "Учебный магазин",
    status: "active",
    role: "owner",
    promotions: true,
    permissions: ["orders", "payments"],
    timeZone: "Asia/Ho_Chi_Minh",
    storefrontUrl: "/?shop=test2",
  };
  await page.route(/\/api\/seller\//u, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/seller/cabinet")
      return route.fulfill({ json: { telegramId: "fixture", current: shop, shops: [shop] } });
    if (path === "/api/seller/personal-offers/offer")
      return route.fulfill({
        json: {
          id: "offer",
          recipientId: "ref",
          recipientName: "Анна Иванова",
          revision: 1,
          goal: "next",
          status: "active",
          usedCount: 0,
          expiresAt: Date.parse("2026-12-06T17:00:00Z"),
          batchId: null,
          currency: "VND",
          allowedActions: { revoke: true },
          terms: {
            kind: "automatic",
            discount: { type: "percent", value: 1000 },
            scope: { type: "all" },
            minimumMinor: 0,
            throughDate: "2026-12-06",
          },
        },
      });
    if (path === "/api/seller/personal-offers/offer/events")
      return route.fulfill({
        json: {
          items: [{ id: "event", type: "issued", occurredAt: 1795924800000, actorLabel: "Система", offerRevision: 1 }],
          nextCursor: null,
        },
      });
    return route.fulfill({ json: {} });
  });
  await page.goto("/seller/personal-offers/offer?store=test2");
  await expect(page.getByText(/10% · Товары без скидки/u).first()).toBeVisible();
  await expect(page.getByText("Использований", { exact: true }).locator("..")).toContainText("0");
  const path = "test-results/personal-detail-390.png";
  await page.screenshot({ path, animations: "disabled" });
  await testInfo.attach("personal-detail-390.png", { path, contentType: "image/png" });
});
