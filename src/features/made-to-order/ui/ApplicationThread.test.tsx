import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";
import type { ApplicationHistory } from "../../../shared/contracts/made-to-order";
import { catalog, emptyCart, offers, preloadStorefrontRoutes, storefront } from "../../../testing/storefront";

beforeAll(() => preloadStorefrontRoutes("/", "/chats", "/applications/$id"));

it("D-MTO-L1-02: медленная история → чтение цены → главная 4→3, остальные непрочитанные сохранены", async () => {
  const observed = new Map<Element, IntersectionObserverCallback>();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        observed.set(target, this.callback);
      }
      disconnect() {}
    },
  );
  localStorage.setItem("korzina:korzina-demo-test2:buyer", "1");
  let unread = 1;
  const reads: unknown[] = [];
  const history: ApplicationHistory = {
    id: "cake",
    productId: "cake",
    name: "Торт",
    image: null,
    customerName: null,
    initialText: "Торт с ягодами",
    open: true,
    revision: 2,
    lastAt: Date.now(),
    unread,
    waiting: true,
    currentOrder: null,
    offerId: "price",
    currency: "VND",
    available: true,
    inCart: false,
    otherSeen: 0,
    entries: [
      {
        id: 11,
        kind: "offer",
        side: "seller",
        createdAt: Date.now(),
        offer: {
          id: "price",
          amountMinor: 320000,
          description: "Торт с ягодами",
          createdAt: Date.now(),
          usedOrder: null,
        },
      },
    ],
  };
  const router = await storefront("/", async (url, init) => {
    if (url.pathname === "/api/profile")
      return Response.json({ telegramLinked: true, summary: { unread: 3 + unread, waiting: true, offers: 0 } });
    if (url.pathname === "/api/auth/contact") return Response.json({ telegramLinked: true });
    if (url.pathname === "/api/catalog/document") return Response.json(catalog);
    if (url.pathname === "/api/catalog/offers") return Response.json(offers);
    if (url.pathname === "/api/cart") return Response.json(emptyCart);
    if (url.pathname === "/api/orders/chat")
      return Response.json({
        chats: [
          {
            applicationId: "cake",
            productName: "Торт",
            preview: "Предложение цены",
            lastAt: Date.now(),
            unread,
            waiting: true,
            writable: true,
            image: null,
          },
          {
            number: 47,
            preview: "Другое сообщение",
            previewKind: "message",
            lastAt: Date.now(),
            unread: 3,
            waiting: true,
            writable: true,
            image: null,
          },
        ],
      });
    if (url.pathname === "/api/applications/cake") {
      await new Promise((resolve) => setTimeout(resolve, 220));
      return Response.json({ ...history, unread });
    }
    if (url.pathname === "/api/applications/cake/read") {
      reads.push(JSON.parse(String(init?.body)));
      unread = 0;
      return Response.json({ ok: true });
    }
    return Response.json({});
  });
  fireEvent.click(await screen.findByRole("button", { name: "Сообщения, непрочитанных: 4" }));
  fireEvent.click(await screen.findByRole("button", { name: /Заявка.*Торт/ }));
  await screen.findByText("Торт с ягодами");
  await waitFor(() => expect(observed.size).toBeGreaterThan(0));
  for (const [target, callback] of observed) {
    callback([{ target, isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver);
  }
  expect(reads).toEqual([]);
  for (const [target, callback] of observed) {
    callback([{ target, isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
  }
  await waitFor(() => expect(reads).toEqual([{ through: 11 }]));
  await router.navigate({ to: "/chats" });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /Заявка.*Торт/ }).querySelector(".count-badge")).toBeNull(),
  );
  expect(screen.getByRole("button", { name: /Заказ №47/ }).querySelector(".count-badge")?.textContent).toBe("3");
  await router.navigate({ to: "/" });
  expect(await screen.findByRole("button", { name: "Сообщения, непрочитанных: 3" })).toBeTruthy();
});
