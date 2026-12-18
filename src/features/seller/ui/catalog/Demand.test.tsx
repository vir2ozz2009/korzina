import { type AnyRoute, createRoute } from "@tanstack/react-router";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";
import type { SellerProduct } from "../../../../shared/contracts/seller-catalog";
import { storefront } from "../../../../testing/storefront";
import { useSellerWorkday } from "../../workday-api";
import { WorkdayStockNotes } from "../workday/WorkdayStockNotes";
import { ProductRoute } from "./CatalogEditorRoutes";

let route: AnyRoute;
beforeAll(async () => {
  const { rootRoute } = await import("../../../../routes/root");
  route = createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/mto-demand",
    component: () => {
      const workday = useSellerWorkday("test2", true);
      return (
        <>
          <WorkdayStockNotes store="test2" notes={workday.data?.stockNotes} />
          <ProductRoute
            store="test2"
            id="cake"
            canWrite
            currency="VND"
            storefront="http://localhost"
            frame={(children, footer) => (
              <>
                {children}
                {footer}
              </>
            )}
          />
        </>
      );
    },
  });
});
it("D-MTO-L3-01: открытая карточка и существующая заметка 0→1→0, несохранённое название сохранено", async () => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  const channels: EventTarget[] = [];
  vi.stubGlobal(
    "BroadcastChannel",
    class extends EventTarget {
      constructor() {
        super();
        channels.push(this);
      }
      postMessage() {}
      close() {}
    },
  );
  let waitingCount = 0;
  const product: SellerProduct = {
    id: "cake",
    name: "Торт",
    description: "",
    ingredients: "",
    storageNotes: "",
    status: "unavailable",
    salePause: null,
    revision: 1,
    categoryId: null,
    brandId: null,
    recommendations: "off",
    recommendationIds: [],
    waitingCount,
    photos: [],
    variants: [
      {
        id: "sku",
        name: "1 кг",
        priceMinor: 1000,
        oldPriceMinor: null,
        stock: 0,
        stockRevision: 1,
        purchased: 0,
        visible: true,
        salePause: null,
        waitingCount,
      },
    ],
  };
  await storefront(
    "/seller/mto-demand",
    async (url) => {
      if (url.pathname === "/api/seller/cabinet")
        return Response.json({
          telegramId: "test",
          current: { id: "test2", slug: "test2", name: "Учебный", role: "owner", permissions: ["orders", "chat"] },
          shops: [],
        });
      if (url.pathname === "/api/seller/orders/live-ticket")
        return Response.json({ error: { code: "INTERNAL", message: "Учебный канал" } }, { status: 503 });
      if (url.pathname === "/api/seller/orders/workday")
        return Response.json({
          version: String(waitingCount),
          stockNotes: [{ id: "note", productId: "cake", name: "Торт", unit: "1 кг", image: null, waitingCount }],
        });
      if (url.pathname === "/api/seller/catalog/products/cake")
        return Response.json({ ...product, waitingCount, variants: [{ ...product.variants[0], waitingCount }] });
      return Response.json({ groups: [] });
    },
    [route],
  );
  const name = await screen.findByRole("textbox", { name: "Название" });
  fireEvent.change(name, { target: { value: "Мой черновик" } });
  await waitFor(() => expect(screen.getAllByText("Ждут 0")).toHaveLength(2));
  await waitFor(() => expect(channels.length).toBeGreaterThan(0));
  for (const count of [1, 0]) {
    waitingCount = count;
    for (const channel of channels) channel.dispatchEvent(new MessageEvent("message", { data: { topic: "offers" } }));
    await waitFor(() => expect(screen.getAllByText(`Ждут ${count}`)).toHaveLength(count ? 3 : 2));
    expect((name as HTMLInputElement).value).toBe("Мой черновик");
    expect(screen.getByRole("button", { name: "Сохранить" })).toBeTruthy();
    if (!count) expect(screen.queryByText("Ждут 1")).toBeNull();
  }
});
