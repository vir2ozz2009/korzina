import type { Cart } from "../src/shared/contracts/cart";
import type { ApplicationHistory } from "../src/shared/contracts/made-to-order";
import { r6Fixture } from "./r6-fixture";
import { expect, test } from "./test";

test("MADE-TO-ORDER / RESTOCK-ASK: заявка → цена → корзина и просьба о поступлении", async ({ page }) => {
  await r6Fixture(page);
  const cart: Cart = { revision: 0, currency: "RUB", lines: [], count: 0, totalMinor: 0, adjustments: [] };
  const initial = "Нужен торт на день рождения: 2 кг, с ягодами.";
  const long = ("С ягодами, 2 кг. " + "ДлиннаяНадписьБезПробелов".repeat(13)).slice(0, 298);
  let history: ApplicationHistory = {
    id: "application",
    productId: "cake",
    name: "Блинный торт",
    image: null,
    customerName: "Анна",
    initialText: initial,
    open: true,
    revision: 1,
    lastAt: Date.now(),
    unread: 0,
    waiting: false,
    currentOrder: null,
    offerId: null,
    currency: "RUB",
    available: true,
    inCart: false,
    otherSeen: 0,
    entries: [],
  };
  let selected = false,
    restockRevision = 0;
  await page.route(/\/api\/auth\/(contact|session)(?:\?|$)/, (route) =>
    route.fulfill({
      json: { phone: null, telegramLinked: true, draftOwner: "telegram:example", subject: "telegram:example" },
    }),
  );
  await page.route(/\/api\/catalog\/products\/(cake|berry)(?:\?|$)/, (route) => {
    const berry = new URL(route.request().url()).pathname.endsWith("berry");
    return route.fulfill({
      json: {
        id: berry ? "berry" : "cake",
        name: berry ? "Клубника садовая" : "Блинный торт",
        madeToOrder: !berry,
        description: "",
        categoryId: "home",
        brandId: null,
        brandName: null,
        catalogVersion: 1,
        currency: "RUB",
        images: [],
        variants: [
          {
            id: berry ? "berry-unit" : "cake-unit",
            name: "1 кг",
            photoId: null,
            priceMinor: berry ? 100000 : 250000,
            guideMinor: berry ? null : 250000,
            oldPriceMinor: null,
            stock: 0,
            available: !berry,
            canRestock: berry,
          },
        ],
        recommendations: { items: [], offers: [] },
      },
    });
  });
  await page.route(/\/api\/(seller\/)?applications(?:\/[^?]+)?(?:\?|$)/, async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname;
    if (request.method() === "GET")
      return route.fulfill({ json: path.endsWith("applications") ? { items: [], count: 0, unread: 0 } : history });
    const body = request.postDataJSON();
    if (path.endsWith("/offer")) {
      const offer = {
        id: "offer",
        amountMinor: body.amountMinor,
        description: body.description,
        createdAt: Date.now(),
        usedOrder: null,
      };
      history = {
        ...history,
        offerId: offer.id,
        revision: history.revision + 1,
        entries: [...history.entries, { id: 2, kind: "offer", side: "seller", createdAt: Date.now(), offer }],
      };
      return route.fulfill({ json: offer });
    }
    if (path.endsWith("/read")) return route.fulfill({ json: { ok: true } });
    history = {
      ...history,
      initialText: body.text,
      entries: [{ id: 1, kind: "message", side: "buyer", createdAt: Date.now(), text: body.text }],
    };
    return route.fulfill({ json: { id: history.id } });
  });
  await page.route(/\/api\/cart(?:\?|$)/, (route) => {
    if (route.request().method() === "POST") {
      const offer = history.entries.find((entry) => entry.offer)?.offer;
      if (offer) {
        cart.lines = [
          {
            variantId: `offer:${offer.id}`,
            productId: "cake",
            name: history.name,
            unit: offer.description,
            image: null,
            priceMinor: offer.amountMinor,
            quantity: 1,
            stock: null,
            available: true,
            offer: { applicationId: history.id, offerId: offer.id, description: offer.description },
          },
        ];
        cart.count = 1;
        cart.totalMinor = offer.amountMinor;
        cart.revision++;
      }
    }
    return route.fulfill({ json: cart });
  });
  await page.route(/\/api\/restock(?:\?|$)/, (route) => {
    if (route.request().method() === "POST") {
      selected = route.request().postDataJSON().selected;
      restockRevision++;
      return route.fulfill({
        json: { variantId: "berry-unit", wave: 0, revision: restockRevision, selected, available: true },
      });
    }
    return route.fulfill({
      json: {
        items: [{ variantId: "berry-unit", wave: 0, revision: restockRevision, selected, available: true }],
        telegramAvailable: true,
      },
    });
  });
  await page.goto("/p/cake?shop=test2");
  await page.getByRole("button", { name: "Заказать", exact: true }).click();
  const request = page.getByRole("dialog");
  const text = request.getByRole("textbox", { name: "Опишите, что нужно" });
  await text.fill("а".repeat(899));
  await expect(request.getByText("899 / 1000")).toHaveCount(0);
  await text.fill("а".repeat(900));
  await expect(request.getByText("900 / 1000")).toBeVisible();
  await text.fill(initial);
  await request.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(page.locator(".m-chat-history")).toContainText(initial);
  await page.goto("/seller/applications/application?shop=test2&store=test2");
  await page.getByRole("button", { name: "Предложить цену", exact: true }).click();
  const editor = page.getByRole("dialog");
  await expect(editor.getByRole("textbox", { name: "Описание" })).toHaveValue(initial);
  await editor.getByRole("textbox", { name: "Сумма" }).fill("3200");
  await editor.getByRole("textbox", { name: "Описание" }).fill(long);
  await editor.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(page.locator(".m-offer")).toContainText(long);
  await page.goto("/applications/application?shop=test2");
  await page.locator(".m-offer").getByRole("button", { name: "В корзину", exact: true }).click();
  await page.getByRole("button", { name: "Перейти в корзину", exact: true }).click();
  await expect(page.locator(".m-quote-line")).toContainText(long);
  await expect(page.locator(".m-quote-line")).not.toContainText("1 шт.");
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.locator(".m-quote-line").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await page.goto("/p/berry?shop=test2");
  await page.getByRole("button", { name: "Привезите ещё", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ждёте ✓", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Ждёте ✓", exact: true }).click();
  await expect(page.getByRole("button", { name: "Привезите ещё", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});
