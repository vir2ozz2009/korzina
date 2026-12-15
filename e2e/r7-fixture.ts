import type { CashbackProgram } from "../src/shared/contracts/cashback";
import type { PromoOffer } from "../src/shared/contracts/promo";
import type { Page } from "./test";
export async function r7Fixture(page: Page, status: PromoOffer["status"] = "active") {
  const shop = {
    id: "fixture",
    slug: "test2",
    name: "Учебный магазин",
    role: "owner",
    status: "active",
    promotions: true,
    permissions: ["promotions", "publish", "products", "payments", "orders"],
    timeZone: "Europe/Moscow",
  };
  let cashback: CashbackProgram = {
    revision: 1,
    status: "active",
    published: { rateBps: 300, limitBps: 3000 },
    draft: null,
  };
  const gift: PromoOffer = {
    id: "gift-one",
    revision: 1,
    status,
    used: 37,
    orders: 12,
    savingsMinor: 184000,
    terms: {
      name: "Три по цене двух",
      kind: "automatic",
      discount: { type: "percent", value: 0 },
      scope: { type: "products", ids: ["tomato"] },
      confirmed: false,
      publicInCart: true,
      group: { type: "gift", buy: 2, gift: 1 },
      throughDate: "2026-12-31",
      ...(status === "scheduled" ? { fromDate: "2026-12-20" } : {}),
    },
  };
  const amount: PromoOffer = {
    id: "amount-one",
    revision: 1,
    status: "active",
    used: 0,
    orders: 0,
    savingsMinor: 0,
    terms: {
      name: "Скидка от суммы",
      kind: "automatic",
      discount: { type: "percent", value: 1000 },
      scope: { type: "all" },
      minimumMinor: 50000,
      confirmed: false,
      publicInCart: false,
    },
  };
  const second = { ...amount, id: "amount-two", terms: { ...amount.terms, name: "Большой заказ" } };
  const catalog = {
    variants: [
      { id: "tomato-sku", productId: "tomato", productName: "Томаты на ветке", name: "500 г", priceMinor: 20000 },
    ],
    categories: [{ id: "veg", name: "Овощи" }],
  };
  const trace = {
    statistics: [] as string[],
    commands: [] as { url: string; body: unknown; key: string | undefined }[],
    pages: [] as string[],
    statuses: [] as string[],
    report: 0,
    broadcast: 0,
  };
  await page.route(/\/api\/seller\/cabinet(?:\?|$)/, (r) =>
    r.fulfill({ json: { telegramId: "fixture", current: shop, shops: [shop] } }),
  );
  await page.route(/\/api\/seller\/orders\/badge(?:\?|$)/, (r) => r.fulfill({ json: { count: 0 } }));
  await page.route(/\/api\/seller\/promotions(?:\/[^?]*)?(?:\?|$)/, async (r) => {
    const url = new URL(r.request().url());
    if (url.pathname.endsWith("/catalog")) return r.fulfill({ json: catalog });
    if (url.pathname.endsWith("/report")) {
      trace.report++;
      return r.fulfill({
        json: {
          orderCount: 12,
          itemsMinor: 1840000,
          savingsMinor: 184000,
          customers: 10,
          guestOrders: 2,
          deliveryMinor: 0,
          thresholdCount: 0,
          thresholdAverage: null,
          purchaseStats: [],
          orders: [],
          nextOffset: null,
        },
      });
    }
    if (r.request().method() === "POST") {
      trace.commands.push({
        url: url.pathname,
        body: r.request().postDataJSON(),
        key: r.request().headers()["idempotency-key"],
      });
      return r.fulfill({ json: gift });
    }
    if (url.pathname.endsWith("/gift-one"))
      return r.fulfill({ json: { ...gift, currency: "RUB", timeZone: "Europe/Moscow" } });
    if (url.pathname.endsWith("/amount-one"))
      return r.fulfill({ json: { ...amount, currency: "RUB", timeZone: "Europe/Moscow" } });
    trace.pages.push(url.searchParams.get("offset") ?? "0");
    if (url.pathname === "/api/seller/promotions") trace.statuses.push(url.searchParams.get("status") ?? "all");
    return r.fulfill({
      json: {
        offers: url.searchParams.get("offset") === "30" ? [second] : [gift, amount],
        prices: [],
        currency: "RUB",
        timeZone: "Europe/Moscow",
        nextOffset: url.searchParams.get("offset") === "30" ? null : 30,
      },
    });
  });
  await page.route(/\/api\/seller\/cashback(?:\?|$)/, async (r) => {
    if (r.request().method() === "POST") {
      const body = r.request().postDataJSON();
      trace.commands.push({ url: r.request().url(), body, key: r.request().headers()["idempotency-key"] });
      cashback = {
        ...cashback,
        revision: cashback.revision + 1,
        status: body.action === "pause" ? "paused" : "active",
        ...(body.terms ? { published: body.terms } : {}),
      };
    }
    return r.fulfill({ json: cashback });
  });
  await page.route(/\/api\/seller\/cashback\/statistics(?:\?|$)/, (r) => {
    trace.statistics.push(r.request().url());
    const seven = new URL(r.request().url()).searchParams.get("from")?.endsWith("09");
    return r.fulfill({
      json: {
        currency: "RUB",
        balanceMinor: 1845000,
        creditedMinor: seven ? 153000 : 612000,
        spentMinor: seven ? 99500 : 398000,
        customers: 214,
        start: 0,
        end: 1,
        asOf: 1,
      },
    });
  });
  await page.route(/\/api\/seller\/favorite-product(?:\?|$)/, (r) =>
    r.fulfill({
      json: {
        status: "disabled",
        revision: 1,
        published: {
          rateBps: 1500,
          assortment: { mode: "all" },
          startMode: "immediate",
          threshold: null,
          durationDays: null,
          changeDays: 7,
        },
        draft: null,
        currency: "RUB",
        timeZone: "Europe/Moscow",
      },
    }),
  );
  await page.route(/\/api\/seller\/regular-orders(?:\?|$)/, (r) =>
    r.fulfill({
      json: { program: { active: false, version: 1, rateBps: 500 }, count: 24, telegram: true, promotions: true },
    }),
  );
  await page.route(/\/api\/seller\/referrals(?:\?|$)/, (r) =>
    r.fulfill({
      json: {
        program: { active: false, version: 0, terms: null },
        currency: "RUB",
        telegram: true,
        promotions: true,
        summary: { invited: 18, purchases: 9, rewards: 7, usedMinor: 210000 },
        items: [],
        nextCursor: null,
      },
    }),
  );
  await page.route(/\/api\/seller\/broadcasts(?:\?|$)/, (r) => {
    if (r.request().method() === "POST") trace.broadcast++;
    return r.fulfill({ json: { botUrl: "https://t.me/example_bot", total: 1240, active: null, rows: [] } });
  });
  await page.route(/\/api\/seller\/broadcasts\/products(?:\?|$)/, (r) =>
    r.fulfill({ json: { products: [{ id: "tomato", name: "Томаты на ветке", detail: "500 г", image: null }] } }),
  );
  return { trace, gift };
}
export function emptyR7Program(path: string): object | undefined {
  if (path === "/api/seller/cashback") return { revision: 0, status: "draft", draft: null, published: null };
  if (path === "/api/seller/favorite-product")
    return { revision: 0, status: "draft", draft: null, published: null, currency: "VND" };
  if (path === "/api/seller/regular-orders")
    return { program: { version: 0, active: false, rateBps: 0 }, count: 0, telegram: true, promotions: true };
  if (path === "/api/seller/referrals")
    return {
      program: { version: 0, active: false, terms: null },
      currency: "VND",
      telegram: true,
      promotions: true,
      summary: { invited: 0, purchases: 0, rewards: 0 },
      items: [],
      nextCursor: null,
    };
}
