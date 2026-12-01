import type { Page } from "@playwright/test";
import type { BuyerOrder } from "../src/shared/contracts/buyer-order";
import type { Cart } from "../src/shared/contracts/cart";
import type { CashbackQuote } from "../src/shared/contracts/cashback";

const pickup = { address: "Учебный магазин", hours: "09:00–20:00" };
const fulfillment = { available: true, mode: "pickup", pickup } as const;
export async function cashbackFixture(page: Page) {
  let revision = 1;
  let spending = false;
  let selected = 20000;
  let excluded = false;
  let without = false;
  let paused = false;
  let needsConfirmation = false;
  const commands: Record<string, unknown>[] = [];
  const quote = (): CashbackQuote => ({
    status: paused ? "paused" : "active",
    programRevision: 1,
    accountRevision: 1,
    rateBps: 500,
    limitBps: 2000,
    availableMinor: 35000,
    reservedMinor: 0,
    eligibleMinor: excluded && !without ? 0 : 100000,
    maximumMinor: paused || (excluded && !without) ? 0 : 20000,
    spendMinor: spending ? selected : 0,
    earnMinor: spending || paused ? 0 : 7500,
    requestedMinor: spending ? selected : null,
    withoutDiscounts: without,
    needsConfirmation,
    units: [],
  });
  const cart = (): Cart => ({
    revision,
    currency: "RUB",
    count: 2,
    itemsMinor: without ? 170000 : 150000,
    totalMinor: (without ? 170000 : 150000) - (spending ? selected : 0),
    cashback: quote(),
    adjustments: spending ? [{ kind: "cashback", sourceId: "cashback", label: "Кэшбэк", amount: -selected }] : [],
    lines: [
      {
        variantId: "bread",
        productId: "bread",
        name: "Хлеб на закваске",
        unit: "500 г",
        quantity: 1,
        priceMinor: 50000,
        totalMinor: 50000,
        stock: 10,
        available: true,
      },
      {
        variantId: "milk",
        productId: "milk",
        name: "Молоко фермерское",
        unit: "1 л",
        quantity: 1,
        priceMinor: 100000,
        totalMinor: 100000 - (spending ? selected : 0),
        stock: 10,
        available: true,
        image: {
          src: "/assets/catalog/milk-17d18e5d1f46-400.webp",
          srcSet: "",
          original: { src: "/assets/catalog/milk-17d18e5d1f46-400.webp" },
        },
      },
    ],
  });
  const order = (number: number): BuyerOrder => ({
    number,
    createdAt: 1796083200000,
    version: 1,
    stage: "completed",
    paymentStatus: "confirmed",
    payment: "cash",
    canCancel: false,
    canReplaceProof: false,
    revision: 1,
    currency: "RUB",
    lines: cart().lines.map((line) => ({ ...line, totalMinor: line.totalMinor ?? line.priceMinor })),
    itemsMinor: 150000,
    totalMinor: 150000,
    deliveryMinor: 0,
    receiving: { mode: "pickup" },
    fulfillment,
    time: null,
    phone: null,
    telegramLinked: true,
    cashback: {
      programRevision: 1,
      rateBps: 500,
      limitBps: 2000,
      mode: "earn",
      spendMinor: 0,
      earnMinor: 7500,
      creditedMinor: 7500,
      units: [],
    },
  });
  await page.route(/\/api\//u, async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/cart") {
      if (route.request().method() === "POST") {
        const input = route.request().postDataJSON();
        commands.push(input);
        if (input.cashbackCompare) {
          const before = cart();
          without = true;
          spending = true;
          selected = 20000;
          const candidate = cart();
          without = false;
          spending = false;
          return route.fulfill({
            json: {
              ...before,
              cashbackAlternative: {
                cart: candidate,
                beforeMinor: before.totalMinor,
                afterMinor: candidate.totalMinor,
                removedDiscounts: ["Скидка на все товары"],
              },
            },
          });
        }
        if (input.cashback) {
          needsConfirmation = false;
          spending = input.cashback.mode === "spend";
          selected = input.cashback.amountMinor ?? 20000;
          without = input.cashback.withoutDiscounts;
          revision++;
        }
      }
      return route.fulfill({ json: cart() });
    }
    if (path === "/api/auth/contact")
      return route.fulfill({ json: { telegramLinked: true, phone: null, region: "RU" } });
    if (path === "/api/auth/guest") return route.fulfill({ json: { kind: "telegram" } });
    if (path === "/api/receiving")
      return route.fulfill({
        json: {
          revision,
          pickup,
          receiving: { mode: "pickup" },
          acceptingOrders: true,
          availability: fulfillment,
          savedAddresses: [],
        },
      });
    if (path === "/api/checkout/summary")
      return route.fulfill({
        json: {
          currency: "RUB",
          acceptingOrders: true,
          shortMinor: 0,
          deliveryMinor: 0,
          totalMinor: cart().totalMinor,
          availability: fulfillment,
        },
      });
    if (path === "/api/profile")
      return route.fulfill({
        json: {
          name: "Учебный покупатель",
          telegramLinked: true,
          phone: null,
          sellerCabinet: false,
          platformAdmin: false,
        },
      });
    if (path === "/api/profile/offers" || path === "/api/profile/public-offers")
      return route.fulfill({ json: { items: [], nextCursor: null } });
    if (path === "/api/cashback")
      return route.fulfill({
        json: {
          account: { currency: "RUB", availableMinor: 35000, reservedMinor: 10000, correctionMinor: 0, revision: 1 },
          program: { revision: 1, status: "active", draft: null, published: { rateBps: 500, limitBps: 2000 } },
          history: Array.from({ length: url.searchParams.has("cursor") ? 2 : 10 }, (_, index) => ({
            id: (url.searchParams.has("cursor") ? 20 : 30) - index,
            orderNumber: 104 - index,
            createdAt: 1796083200000 - index * 86400000,
            kind: "credited",
            amountMinor: 7500,
            correctionMinor: 0,
            reason: "credited",
          })),
          cursor: url.searchParams.has("cursor") ? null : "1796083200000.21",
        },
      });
    if (/^\/api\/orders\/\d+$/u.test(path)) return route.fulfill({ json: order(Number(path.split("/").at(-1))) });
    if (path === "/api/orders/active") return route.fulfill({ json: { rev: "1", data: { orders: [], count: 0 } } });
    if (path === "/api/favorites") return route.fulfill({ json: { ids: [], revision: 0 } });
    if (path === "/api/cart/promotions" || path === "/api/cart/personal-offers") return route.fulfill({ json: [] });
    return route.continue();
  });
  return {
    commands,
    pause: () => {
      paused = true;
      needsConfirmation = true;
      spending = false;
      without = false;
      revision++;
    },
    exclude: () => {
      excluded = true;
      spending = false;
      without = false;
      revision++;
    },
  };
}
