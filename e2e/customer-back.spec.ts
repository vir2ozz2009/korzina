import { expect, test } from "@playwright/test";

test("13.1: order opens customer and Back returns to the same order", async ({ page }, testInfo) => {
  const shop = {
    id: "fixture",
    slug: "test2",
    name: "Учебный магазин",
    status: "active",
    role: "owner",
    promotions: true,
    permissions: ["orders", "payments", "assembly", "chat"],
    timeZone: "Asia/Ho_Chi_Minh",
    storefrontUrl: "/?shop=test2",
  };
  const order = {
    number: 123,
    customerId: "ref",
    revision: 1,
    version: 1,
    createdAt: 1795924800000,
    currency: "VND",
    stage: "placed",
    payment: "cash",
    paymentStatus: "unpaid",
    itemsMinor: 100000,
    deliveryMinor: 0,
    totalMinor: 100000,
    time: null,
    phone: null,
    customerName: "Учебный покупатель",
    telegramUsername: "test_buyer",
    telegramLinked: true,
    receiving: { mode: "pickup" },
    fulfillment: { mode: "pickup", available: true, pickup: { address: "Магазин" } },
    lines: [],
    permissions: { payments: true, assembly: true, chat: true },
    canCancel: true,
    canReplaceProof: false,
    packed: [],
    receipts: [],
    events: [],
    handedOff: false,
    readyForPickup: false,
    deliveryAssigned: false,
    paymentRequired: false,
    timeZone: shop.timeZone,
    balance: { paidMinor: 0, outstandingMinor: 100000, debtMinor: 0, refundMinor: 0 },
  };
  await page.route(/\/api\/seller\//u, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/seller/cabinet")
      return route.fulfill({ json: { telegramId: "fixture", current: shop, shops: [shop] } });
    if (path === "/api/seller/orders/123") return route.fulfill({ json: order });
    if (path === "/api/seller/customers")
      return route.fulfill({
        json: {
          items: [
            {
              id: "ref",
              displayName: "Учебный покупатель",
              phone: null,
              telegramUsername: "test_buyer",
              confirmed: true,
              inProgress: 1,
              lastOrderAt: "2026-11-29T04:00:00.000Z",
              revision: "1",
            },
          ],
          totalCount: 1,
          eligibleCount: 1,
          revision: "1",
          filterDate: "2026-11-29",
          nextCursor: null,
        },
      });
    if (path === "/api/seller/customers/ref")
      return route.fulfill({
        json: {
          customer: {
            id: "ref",
            displayName: "Учебный покупатель",
            phone: "+79990000000",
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
            money: { purchasesMinor: 1300000, averageMinor: 650000, currency: "VND" },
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
    if (path === "/api/seller/personal-offers")
      return route.fulfill({ json: { items: [], permanent: null, nextCursor: null } });
    if (path === "/api/seller/orders/badge") return route.fulfill({ json: { rev: "1", count: 0 } });
    if (path === "/api/seller/chat/badge") return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/seller/orders/123?store=test2");
  await expect(page.getByRole("link", { name: "@test_buyer" })).toHaveAttribute("href", "https://t.me/test_buyer");
  await expect(page.getByRole("button", { name: "Учебный покупатель" }).getByRole("img")).toBeVisible();
  await page.getByRole("button", { name: "Учебный покупатель" }).getByRole("img").click();
  await expect(page).toHaveURL(/\/seller\/customers\/ref\?/u);
  await expect(page.getByRole("heading", { name: "Учебный покупатель" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Учебный покупатель" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Покупки", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Кабинет продавца" })).toHaveCount(0);
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => {} } }),
  );
  await page.getByRole("button", { name: "Скопировать телефон" }).click();
  await expect(page.getByText("Телефон скопирован")).toBeVisible();
  await expect(page.getByText("Телефон скопирован")).toBeHidden();
  await expect(page.getByRole("link", { name: "@test_buyer" })).toHaveAttribute("href", "https://t.me/test_buyer");
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.screenshot({ path: `test-results/customer-card-${width}.png`, animations: "disabled" });
  }
  await page.getByRole("button", { name: "Все заказы" }).click();
  await expect(page.getByText("Учебный покупатель", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Заказ №123/u })).toContainText(/100\s*000/u);
  await expect(page.getByRole("button", { name: "Все", exact: true })).toHaveAttribute("aria-pressed", "true");
  const historyPath = "test-results/customer-history-390.png";
  await page.screenshot({ path: historyPath, animations: "disabled" });
  await testInfo.attach("customer-history-390.png", { path: historyPath, contentType: "image/png" });
  await page.getByRole("button", { name: "Выполнены", exact: true }).click();
  await expect(page).toHaveURL(/filter=completed/u);
  await page.getByRole("button", { name: "Назад" }).first().click();
  await expect(page).toHaveURL(/\/seller\/customers\/ref\?/u);
  await page.getByRole("button", { name: "Назад" }).first().click();
  await expect(page).toHaveURL(/\/seller\/orders\/123\?/u);
  await page.goto("/seller/customers?store=test2");
  await expect(page.getByPlaceholder("Имя или телефон")).toBeVisible();
  await expect(page.getByRole("link", { name: "@test_buyer" })).toHaveAttribute("href", "https://t.me/test_buyer");
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.screenshot({ path: `test-results/customers-${width}.png`, animations: "disabled" });
  }
  await page.getByRole("button", { name: "Выдать скидку нескольким покупателям" }).click();
  const checkbox = page.getByRole("checkbox");
  await page
    .getByRole("link", { name: "@test_buyer" })
    .evaluate((link) => link.addEventListener("click", (e) => e.preventDefault()));
  await page.getByRole("link", { name: "@test_buyer" }).click();
  await expect(checkbox).not.toBeChecked();
  await checkbox.check();
  await expect(page.getByText("Выбрано 1")).toBeVisible();
  await page.getByPlaceholder("Имя или телефон").fill("Учебный");
  await expect(page.getByText("Выбор сброшен: изменён поиск")).toBeVisible();
  await expect(checkbox).not.toBeChecked();
  await expect(page).toHaveURL(/\/seller\/customers\?/u);
});
