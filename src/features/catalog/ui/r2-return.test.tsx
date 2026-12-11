import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeAll, expect, it } from "vitest";
import { catalog, emptyCart, list, offers, preloadStorefrontRoutes, storefront } from "../../../testing/storefront";

beforeAll(() => preloadStorefrontRoutes("/search", "/categories"));
function support(url: URL) {
  if (url.pathname === "/api/cart") return Response.json(emptyCart);
  if (url.pathname === "/api/catalog/document") return Response.json(catalog);
  if (url.pathname === "/api/catalog/live") return Response.json(offers);
  return new Response(null, { status: 404 });
}

it("D-R2-L01: пустой поиск с активным условием оставляет отдельный сброс без панели; сброс сохраняет запрос", async () => {
  const router = await storefront("/search?q=молоко&inStock=1", (url) => {
    if (url.pathname === "/api/catalog/search")
      return Response.json({
        ...list,
        count: url.searchParams.get("q") === "молоко" ? 1 : 0,
        items: url.searchParams.get("q") === "молоко" ? list.items : [],
        preferred: {},
        suggestion: null,
      });
    return support(url);
  });
  await screen.findByRole("group", { name: "Управление списком" });
  await act(() => router.navigate({ to: "/search", search: { q: "несуществует", inStock: "1" } }));
  await screen.findByText("По этим фильтрам ничего не найдено");
  expect(screen.queryByRole("group", { name: "Управление списком" })).toBeNull();
  expect(screen.queryByRole("button", { name: /Сортировка/ })).toBeNull();
  expect(screen.queryByText("0 товаров")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Сбросить фильтры" }));
  await waitFor(() => expect(router.state.location.search.inStock).toBeUndefined());
  expect(router.state.location.search.q).toBe("несуществует");
  await screen.findByText("Ничего не нашли");
  expect(screen.queryByRole("group", { name: "Управление списком" })).toBeNull();
});

it("А-05: пустая категория с фильтром сохраняет панель обычного списка", async () => {
  await storefront("/c/home?inStock=1&max=1", (url) => {
    if (url.pathname === "/api/catalog/page") return Response.json({ ...list, count: 0, items: [] });
    return support(url);
  });
  await screen.findByRole("group", { name: "Управление списком" });
  expect(screen.getByRole("button", { name: /Сортировка/ })).toBeTruthy();
});
