import { expect, test } from "./test";

test("13.1: one-time personal offer form is usable at 360 and 390 px", async ({ page }, testInfo) => {
  const shop = {
    id: "fixture",
    slug: "test2",
    name: "Учебный магазин",
    status: "active",
    role: "owner",
    promotions: true,
    permissions: ["orders", "payments", "chat"],
    timeZone: "Asia/Ho_Chi_Minh",
    storefrontUrl: "/?shop=test2",
  };
  let issued = false;
  await page.route(/\/api\/seller\//u, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/seller/cabinet")
      return route.fulfill({ json: { telegramId: "fixture", current: shop, shops: [shop] } });
    if (path === "/api/seller/customers/ref")
      return route.fulfill({
        json: {
          customer: {
            id: "ref",
            displayName: "Учебный покупатель",
            phone: null,
            telegramUsername: "test_buyer",
            confirmed: true,
            lastOrderAt: "2026-11-29T04:00:00.000Z",
            revision: "1",
          },
          summary: {
            revision: "1",
            totalOrders: 1,
            inProgress: 1,
            completed: 0,
            lastCompletedAt: null,
            historyComplete: true,
          },
        },
      });
    if (path === "/api/seller/customers/ref/orders")
      return route.fulfill({
        json: {
          items: [{ number: 123, createdAt: 1795924800000, stage: "placed", totalMinor: 100000, currency: "VND" }],
          nextCursor: null,
        },
      });
    if (path === "/api/seller/personal-offers/notification-preview")
      return route.fulfill({ json: { total: 1, eligible: 1, reasons: [] } });
    if (path === "/api/seller/personal-offers/offer") return route.fulfill({ json: { notification: "Отправлено" } });
    if (path === "/api/seller/personal-offers" && route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toMatchObject({
        recipientId: "ref",
        goal: "next",
        kind: "automatic",
        discount: { type: "percent", value: 1000 },
        scope: { type: "all" },
        minimumMinor: 0,
        notifyTelegram: true,
      });
      issued = true;
      return route.fulfill({ json: { id: "offer", revision: 1, notification: "Отправлено" } });
    }
    if (path === "/api/seller/personal-offers")
      return route.fulfill({
        json: {
          items: [
            ...(issued
              ? [
                  {
                    id: "offer",
                    revision: 1,
                    goal: "next",
                    status: "active",
                    usedCount: 0,
                    expiresAt: null,
                    terms: { kind: "automatic", discount: { type: "percent", value: 1000 } },
                  },
                ]
              : []),
            ...[1, 2, 3, 4].map((value) => ({
              id: `base-${value}`,
              revision: 1,
              goal: "next",
              status: "active",
              usedCount: 0,
              expiresAt: null,
              terms: {
                kind: "automatic",
                discount: value === 3 ? { type: "fixed", value: 5000 } : { type: "percent", value: value * 100 },
              },
            })),
          ],
          currency: "VND",
          permanent: null,
          nextCursor: null,
        },
      });
    if (path === "/api/seller/promotions")
      return route.fulfill({ json: { offers: [], prices: [], currency: "VND", nextOffset: null } });
    if (path === "/api/seller/promotions/catalog") return route.fulfill({ json: { variants: [], categories: [] } });
    if (path === "/api/seller/orders/badge") return route.fulfill({ json: { rev: "1", count: 0 } });
    if (path === "/api/seller/chat/badge") return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/seller/customers/ref?store=test2");
  await expect(page.getByRole("button", { name: /Личное · −5\s*000/u })).toBeVisible();
  await expect(page.getByRole("button", { name: /Личное · −4%/u })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Отозвать", exact: true })).toHaveCount(0);
  const order = page.getByRole("button", { name: /Заказ №123/u });
  await expect(order).toContainText("Новый");
  await expect(order).toContainText(/100\s*000/u);
  await page.getByRole("button", { name: "Дать скидку" }).click();
  await page.getByLabel("Размер скидки").fill("10");
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const button = page.getByRole("button", { name: "Выдать скидку" });
    await expect(button).toBeVisible();
    await expect
      .poll(async () => {
        const bounds = await button.boundingBox();
        return bounds ? bounds.y + bounds.height : Infinity;
      })
      .toBeLessThanOrEqual(844);
    const path = `test-results/personal-offer-${width}.png`;
    await page.screenshot({ path, animations: "disabled" });
    await testInfo.attach(`personal-offer-${width}.png`, { path, contentType: "image/png" });
    const scroller = page.getByRole("dialog").locator("div.overflow-y-auto").first();
    await scroller.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(page.locator("dt").filter({ hasText: "Как применяется" })).toBeVisible();
    await page.screenshot({ path: `test-results/personal-offer-summary-${width}.png`, animations: "disabled" });
    await scroller.evaluate((element) => {
      element.scrollTop = 0;
    });
  }
  await page.getByRole("button", { name: "Выдать скидку" }).click();
  await expect(page.getByRole("heading", { name: "Предложение выдано: 1" })).toBeVisible();
  await expect(page.getByText("Отправлено", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Готово", exact: true }).click();
  await expect(page.getByRole("button", { name: /Личное · −10%/u })).toBeVisible();
});
