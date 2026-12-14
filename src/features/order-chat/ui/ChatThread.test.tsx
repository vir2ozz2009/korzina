import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";
import { preloadStorefrontRoutes, storefront } from "../../../testing/storefront";

// Measure the read lifecycle, without spending its budget on unrelated lazy imports.
beforeAll(() => preloadStorefrontRoutes("/profile", "/chats", "/orders/$number/chat"));

it("D-R5-L3-01: после медленной загрузки видимое сообщение снимает unread строки/профиля, сохраняя ожидания", async () => {
  let intersect: ((visible: boolean) => void) | undefined;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        intersect = (visible) =>
          this.callback(
            [{ target, isIntersecting: visible } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          );
      }
      disconnect() {}
    },
  );
  let unread = 2;
  const reads: unknown[] = [];
  const router = await storefront("/profile", async (url, init) => {
    if (url.pathname === "/api/profile")
      return Response.json({
        name: "Учебный покупатель",
        phone: "+84912345678",
        revision: 1,
        telegramLinked: true,
        summary: { waiting: true, unread, offers: 0 },
        region: "VN",
      });
    if (url.pathname === "/api/auth/contact") return Response.json({ telegramLinked: true });
    if (url.pathname === "/api/profile/addresses") return Response.json({ addresses: [] });
    if (url.pathname === "/api/orders/chat")
      return Response.json({
        chats: [47, 44, 45].map((number) => ({
          number,
          stage: "ready",
          lastAt: Date.now(),
          preview: "Учебное сообщение",
          unread: number === 47 ? unread : 0,
          waiting: number !== 47,
          writable: true,
          image: null,
          previewKind: "message",
          previewSide: "seller",
        })),
      });
    if (url.pathname === "/api/orders/chat/47") {
      await new Promise((resolve) => setTimeout(resolve, 220));
      return Response.json({
        entries: [10, 11].map((id) => ({
          id,
          createdAt: Date.now(),
          side: "seller",
          kind: "message",
          text: `Входящее ${id}`,
        })),
        writable: true,
      });
    }
    if (url.pathname === "/api/orders/chat/47/read") {
      reads.push(JSON.parse(String(init?.body)));
      unread = 0;
      return Response.json({ unread });
    }
    return Response.json({});
  });
  fireEvent.click(await screen.findByRole("button", { name: "Сообщения 2" }));
  fireEvent.click(await screen.findByRole("button", { name: /Заказ №47/ }));
  await screen.findByText("Входящее 11");
  await waitFor(() => expect(intersect).toBeDefined());
  intersect?.(false);
  expect(reads).toEqual([]);
  intersect?.(true);
  await waitFor(() => expect(reads).toEqual([{ through: 11 }]));
  await router.navigate({ to: "/chats" });
  const row = await screen.findByRole("button", { name: /Заказ №47/ });
  await waitFor(() => expect(row.querySelector(".count-badge")).toBeNull());
  for (const number of [44, 45])
    expect(
      within(screen.getByRole("button", { name: new RegExp(`Заказ №${number}`) })).getByText("Нужен ответ"),
    ).toBeTruthy();
  await router.navigate({ to: "/profile" });
  expect(await screen.findByRole("button", { name: "Сообщения" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Заказы, ждёт ответа" })).toBeTruthy();
});
