import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";
import { preloadStorefrontRoutes, storefront } from "../../../testing/storefront";

let inbox: typeof import("../../../routes/cabinet-routes")["sellerRoutes"];
beforeAll(async () => {
  inbox = (await import("../../../routes/cabinet-routes")).sellerRoutes.filter(
    (r) => "path" in r.options && r.options.path === "/seller/inbox",
  );
  await inbox[0].options.component?.preload?.();
  await preloadStorefrontRoutes("/seller/applications/$id");
  await import("./ApplicationThread");
});
it("D-MTO-L3-03: первый переход из завершённых не показывает чат заказа с неверным номером", async () => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const seen: string[] = [];
  const observer = new MutationObserver(() => seen.push(document.body.textContent ?? ""));
  observer.observe(document.body, { childList: true, subtree: true });
  try {
    await storefront(
      "/seller/inbox?store=test2",
      async (url) => {
        if (url.pathname === "/api/seller/cabinet")
          return Response.json({
            telegramId: "test",
            shops: [],
            current: {
              id: "test2",
              slug: "test2",
              name: "Учебный магазин",
              role: "owner",
              permissions: ["chat", "orders"],
              status: "active",
            },
          });
        if (url.pathname === "/api/seller/chat")
          return Response.json({
            chats: [
              {
                applicationId: "closed",
                productName: "Торт",
                preview: "Заявка закрыта",
                lastAt: Date.now(),
                unread: 0,
                writable: false,
                waiting: false,
                image: null,
              },
            ],
            closedCount: 1,
          });
        if (url.pathname === "/api/seller/applications/closed") {
          await new Promise((resolve) => setTimeout(resolve, 180));
          return Response.json({
            id: "closed",
            productId: "cake",
            name: "Торт",
            customerName: "Покупатель",
            open: false,
            currency: "VND",
            revision: 1,
            available: true,
            currentOrder: null,
            entries: [{ id: 1, kind: "closed", side: "system", createdAt: Date.now() }],
          });
        }
        return Response.json({});
      },
      inbox,
    );
    fireEvent.click(await screen.findByRole("button", { name: /Завершённые/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Заявка.*Торт/ }));
    await waitFor(
      () => expect(screen.getAllByText("Заявка закрыта. История доступна для чтения").length).toBeGreaterThan(0),
      { timeout: 1400 },
    );
    expect(seen.some((text) => text.includes("Переписка недоступна"))).toBe(false);
  } finally {
    observer.disconnect();
  }
});
