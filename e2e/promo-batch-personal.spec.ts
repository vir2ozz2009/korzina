import { expect, test } from "./test";

test("13.1: group result opens an offer and Back restores the result", async ({ page }, testInfo) => {
  const shop = {
    id: "fixture",
    slug: "test2",
    name: "Учебный магазин",
    status: "active",
    role: "employee",
    teamRole: "manager",
    promotions: true,
    permissions: [],
    timeZone: "Asia/Ho_Chi_Minh",
  };
  const offer = {
    goal: "next",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: null,
  };
  const result = { id: "batch1", offer, currency: "VND", total: 1, issued: 1, failed: 0, pending: 0, errors: [] };
  await page.route(/\/api\/seller\//u, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/seller/personal-offers/notification-preview")
      return route.fulfill({ json: { total: 1, eligible: 1, reasons: [] } });
    if (path === "/api/seller/cabinet")
      return route.fulfill({ json: { telegramId: "fixture", current: shop, shops: [shop] } });
    if (path === "/api/seller/promotions")
      return route.fulfill({ json: { currency: "VND", prices: [], nextOffset: null, offers: [] } });
    if (path === "/api/seller/promotions/catalog") return route.fulfill({ json: { variants: [], categories: [] } });
    if (path === "/api/seller/personal-offers/audience")
      return route.fulfill({
        json: {
          items: [{ id: "ref", displayName: "Анна", phone: null, telegramUsername: null, confirmed: true }],
          totalCount: 1,
          eligibleCount: 1,
          revision: "1",
          filterDate: "2026-11-29",
          nextCursor: null,
        },
      });
    if (path === "/api/seller/personal-offers/batches" || path === "/api/seller/personal-offers/batches/batch1")
      return route.fulfill({ json: result });
    if (path === "/api/seller/personal-offers/batches/batch1/items")
      return route.fulfill({
        json: {
          items: [
            {
              recipientId: "ref",
              recipientName: "Анна",
              offerId: "o1",
              state: "issued",
              error: null,
              notification: "Отправлено",
            },
          ],
          nextCursor: null,
        },
      });
    if (path === "/api/seller/personal-offers/o1")
      return route.fulfill({
        json: {
          id: "o1",
          currency: "VND",
          revision: 1,
          recipientId: "ref",
          recipientName: "Анна",
          goal: "next",
          status: "active",
          usedCount: 0,
          expiresAt: null,
          terms: { ...offer, name: "Личная скидка", confirmed: true },
          allowedActions: { revoke: false },
        },
      });
    if (path === "/api/seller/personal-offers/o1/events")
      return route.fulfill({ json: { items: [], nextCursor: null } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/seller/customers?store=test2&source=winback");
  await page.getByRole("checkbox", { name: /Анна/u }).check();
  await page.getByRole("button", { name: "Выдать предложение · 1" }).click();
  await page.getByLabel("Размер скидки").fill("10");
  await page.getByRole("button", { name: "Выдать скидку" }).click();
  await expect(page.getByText("Выбрано: 1")).toBeVisible();
  await page.getByRole("button", { name: "Подтвердить выдачу" }).click();
  await expect(page.getByText(/Условия: −10%/u)).toBeVisible();
  const issued = page.getByRole("link").filter({ hasText: "Анна" });
  await expect(issued).toBeVisible();
  const path = "test-results/group-result-390.png";
  await page.screenshot({ path, animations: "disabled" });
  await testInfo.attach("group-result-390.png", { path, contentType: "image/png" });
  await issued.click();
  await expect(page).toHaveURL(/\/seller\/personal-offers\/o1/u);
  await page.getByRole("button", { name: "Назад" }).first().click();
  await expect(page.getByText(/Условия: −10%/u)).toBeVisible();
  await expect(page.getByRole("link").filter({ hasText: "Анна" })).toBeVisible();
});
