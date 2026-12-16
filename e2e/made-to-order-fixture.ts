import type { Cart } from "../src/shared/contracts/cart";
import type { ApplicationHistory } from "../src/shared/contracts/made-to-order";
import { r6Fixture } from "./r6-fixture";
import type { Page } from "./test";

export async function madeToOrderFixture(page: Page, otherUnread = 0) {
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
  const buyerSignals: ((data: string) => void)[] = [];
  await page.route(/\/api\/orders\/live-ticket(?:\?|$)/, (route) => route.fulfill({ json: { ticket: "buyer-test" } }));
  await page.routeWebSocket(/\/api\/orders\/live\?/, (socket) => {
    buyerSignals.push((data) => socket.send(data));
  });
  let unread = 0,
    historyDelay = 0;
  await page.route(/\/api\/profile(?:\?|$)/, (route) =>
    route.fulfill({
      json: { telegramLinked: true, summary: { unread: otherUnread + unread, waiting: false, offers: 0 } },
    }),
  );
  await page.route(/\/api\/orders\/chat(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        chats: [
          {
            applicationId: history.id,
            productName: history.name,
            lastAt: history.lastAt,
            preview: "Предложение цены",
            unread,
            waiting: true,
            writable: true,
            image: null,
            previewKind: "message",
            previewSide: "seller",
          },
          ...(otherUnread
            ? [
                {
                  number: 47,
                  stage: "ready",
                  lastAt: history.lastAt,
                  preview: "Другое сообщение",
                  unread: otherUnread,
                  waiting: true,
                  writable: true,
                  image: null,
                  previewKind: "message",
                  previewSide: "seller",
                },
              ]
            : []),
        ],
      },
    }),
  );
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
    if (request.method() === "GET") {
      if (historyDelay && !path.endsWith("applications"))
        await new Promise((resolve) => setTimeout(resolve, historyDelay));
      return route.fulfill({ json: path.endsWith("applications") ? { items: [], count: 0, unread: 0 } : history });
    }
    const body = request.postDataJSON();
    if (path.endsWith("/offer")) {
      unread = 1;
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
        entries: [
          ...history.entries,
          { id: history.entries.length + 1, kind: "offer", side: "seller", createdAt: Date.now(), offer },
        ],
      };
      return route.fulfill({ json: offer });
    }
    if (path.endsWith("/read")) {
      if (!path.includes("/seller/")) unread = 0;
      return route.fulfill({ json: { ok: true } });
    }
    if (path.endsWith("/application")) {
      const side = path.includes("/seller/") ? "seller" : "buyer";
      history = {
        ...history,
        entries: [
          ...history.entries,
          {
            id: history.entries.length + 1,
            kind: "message",
            side,
            createdAt: Date.now(),
            text: body.text,
          },
        ],
      };
      return route.fulfill({ json: { id: history.entries.length } });
    }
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
  return {
    initial,
    long,
    buyerSignals,
    get unread() {
      return unread;
    },
    set unread(value: number) {
      unread = value;
    },
    set historyDelay(value: number) {
      historyDelay = value;
    },
  };
}
