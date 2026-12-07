import { expect, test } from "./test";

test("13.1: personal example opens calculated and refreshes its selected products", async ({ page }, testInfo) => {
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
  const variants = [
    {
      id: "v1",
      productId: "p1",
      productName: "Молоко фермерское",
      name: "1 л",
      image: "/assets/catalog/milk-17d18e5d1f46-400.webp",
    },
    {
      id: "v2",
      productId: "p2",
      productName: "Круассан",
      name: "1 шт.",
      image: "/assets/catalog/croissant-dff64e026710-400.webp",
    },
    { id: "v3", productId: "p3", productName: "Яблоки", name: "1 шт." },
  ];
  await page.route(/\/api\/seller\//u, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/seller/personal-offers/notification-preview")
      return route.fulfill({ json: { total: 1, eligible: 1, reasons: [] } });
    if (path === "/api/seller/cabinet")
      return route.fulfill({ json: { telegramId: "fixture", current: shop, shops: [shop] } });
    if (path === "/api/seller/customers/ref")
      return route.fulfill({
        json: {
          customer: {
            id: "A42",
            displayName: "Анна Иванова",
            phone: null,
            telegramUsername: "anna_ivanova",
            confirmed: true,
          },
          summary: {
            money: { currency: "VND", purchasesMinor: 1300000, averageMinor: 650000 },
            totalOrders: 4,
            completed: 2,
            inProgress: 1,
            historyComplete: true,
            lastCompletedAt: "2026-11-25T00:00:00Z",
          },
        },
      });
    if (path === "/api/seller/customers/ref/orders") return route.fulfill({ json: { items: [], nextCursor: null } });
    if (path === "/api/seller/personal-offers") return route.fulfill({ json: { items: [], permanent: null } });
    if (path === "/api/seller/promotions")
      return route.fulfill({ json: { offers: [], prices: [], currency: "VND", nextOffset: null } });
    if (path === "/api/seller/promotions/catalog")
      return route.fulfill({ json: { currency: "VND", variants, categories: [] } });
    if (path === "/api/seller/personal-offers/example-source")
      return route.fulfill({
        json: {
          lines: [
            { variantId: "v1", quantity: 1, priceMinor: 80000 },
            { variantId: "v2", quantity: 1, priceMinor: 80000 },
          ],
        },
      });
    if (path === "/api/seller/personal-offers/example") {
      const input = route.request().postDataJSON();
      expect(input.draft.recipientId).toBe("ref");
      expect(input.enteredCode).toBeNull();
      expect(input.draftOnly).toBe(true);
      const count = input.lines.reduce((sum: number, line: { quantity: number }) => sum + line.quantity, 0);
      return route.fulfill({
        json: {
          before: { totalMinor: count * 80000 },
          after: {
            totalMinor: count * 72000,
            adjustments: [{ label: "Личная скидка 10%", amount: -count * 8000 }],
            lines: input.lines.map((line: { variantId: string; quantity: number }) => {
              const v = variants.find((item) => item.id === line.variantId);
              return {
                variantId: line.variantId,
                productId: v?.productId,
                name: v?.productName,
                unit: v?.name,
                quantity: line.quantity,
                priceMinor: 80000,
                available: true,
                stock: 20,
                ...(v?.image && { image: { src: v.image } }),
              };
            }),
          },
          excluded: [],
          exampleProblem: null,
          winner: { label: "Личная скидка 10%" },
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/seller/customers/ref?store=test2");
  await page.getByRole("button", { name: "Дать скидку" }).click();
  await page.getByLabel("Размер скидки").fill("10");
  await page.getByRole("button", { name: "Посмотреть в корзине" }).click();
  const dialog = page.getByRole("dialog", { name: "Корзина · пример" });
  await expect(dialog.getByRole("img", { name: "Молоко фермерское" })).toBeVisible();
  await expect(dialog.getByRole("img", { name: "Круассан" })).toBeVisible();
  await expect(dialog.getByText("Итого с предложением").locator("..")).toContainText(/144\s*000/u);
  await expect(dialog.getByText("До нового предложения")).toHaveCount(0);
  await expect(dialog.getByLabel("Промокод")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Рассчитать" })).toHaveCount(0);
  const initial = "test-results/personal-example-initial-390.png";
  await page.screenshot({ path: initial, animations: "disabled" });
  await testInfo.attach("personal-example-initial-390.png", { path: initial, contentType: "image/png" });
  await dialog.getByRole("button", { name: "Увеличить количество" }).first().click();
  await expect(dialog.getByText("Итого с предложением").locator("..")).toContainText(/216\s*000/u);
  await dialog.getByRole("button", { name: "Изменить товары" }).click();
  const picker = page.getByRole("dialog", { name: "Товары для примера" });
  await expect(dialog).toBeHidden();
  await expect(picker.getByRole("checkbox", { name: "Молоко фермерское · 1 л" })).toBeChecked();
  await expect(picker.getByRole("checkbox", { name: "Круассан · 1 шт." })).toBeChecked();
  const picked = "test-results/personal-example-picker-390.png";
  await page.screenshot({ path: picked, animations: "disabled" });
  await testInfo.attach("personal-example-picker-390.png", { path: picked, contentType: "image/png" });
  await picker.getByRole("button", { name: "Готово" }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Итого с предложением").locator("..")).toContainText(/216\s*000/u);
});
