import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, expect, it } from "vitest";
import {
  catalog,
  emptyCart,
  filledCart,
  list,
  offers,
  preloadStorefrontRoutes,
  product,
  storefront,
} from "../../../testing/storefront";

const signals = { sale: true, bundles: true, version: "one", validUntil: null };
const bundle = {
  id: "breakfast",
  revision: 1,
  name: "Завтрак дома",
  currency: "VND",
  priceMinor: 60000,
  comparisonMinor: 70000,
  limit: 2,
  components: [
    { variantId: "sku-01", productId: "product-01", name: "Томаты", unit: "500 г", quantity: 2, image: null },
    { variantId: "sku-02", productId: "product-01", name: "Томаты", unit: "1 кг", quantity: 1, image: null },
  ],
};
function support(url: URL) {
  switch (url.pathname) {
    case "/api/catalog/offer-signals":
      return Response.json(signals);
    case "/api/catalog/document":
      return Response.json(catalog);
    case "/api/catalog/page":
      return Response.json(list);
    case "/api/catalog/live":
      return Response.json(offers);
    case "/api/cart":
      return Response.json(emptyCart);
    case "/api/auth/contact":
      return Response.json({ phone: null, telegramLinked: false, region: "VN" });
    case "/api/auth/guest":
      return Response.json({});
    case "/api/catalog/products/product-01":
      return Response.json(product);
    default:
      return new Response(null, { status: 404 });
  }
}
beforeAll(() => preloadStorefrontRoutes("/categories", "/brands", "/search", "/sales", "/bundles"));
it("А-01–04: три вкладки, все товары одной карточкой, имя бренда только в шапке без заказов", async () => {
  const calls: string[] = [];
  const router = await storefront("/categories", (url) => {
    calls.push(url.pathname);
    if (url.pathname === "/api/catalog/page")
      return Response.json({
        ...list,
        brands: [{ id: "brand-1", name: "Длинный бренд", parentId: null, hasProducts: true, image: null }],
      });
    return support(url);
  });
  await screen.findByRole("heading", { name: "Каталог" });
  expect(screen.getByRole("navigation", { name: "Разделы каталога" }).textContent).toBe("КатегорииПодборкиБренды");
  expect(await screen.findAllByRole("link", { name: /Все товары/ })).toHaveLength(1);
  fireEvent.click(screen.getByRole("link", { name: "Бренды" }));
  fireEvent.click(await screen.findByRole("link", { name: /Длинный бренд/ }));
  await screen.findByRole("heading", { name: "Длинный бренд" });
  expect(screen.getAllByText("Длинный бренд")).toHaveLength(1);
  expect(calls.some((p) => p.includes("active-orders"))).toBe(false);
  expect(router.state.location.pathname).toBe("/b/brand-1");
});
it("А-12–14: группы лентами, ненайденное до фильтров, Все открывает обычный поиск и Back восстанавливает запрос", async () => {
  const copies = Array.from({ length: 4 }, (_, i) => ({
    ...catalog.items[0],
    id: `milk-${i}`,
    name: `Молоко ${i}`,
    variants: [{ id: `milk-v-${i}`, name: "1 л", photoId: null }],
  }));
  const grouped = {
    items: copies,
    offers: { ...offers, items: copies.map((p, i) => ({ ...offers.items[0], id: `milk-v-${i}`, productId: p.id })) },
    groups: [
      { term: "молоко", ids: copies.map((p) => p.id), preferred: {} },
      { term: "яйца", ids: [], preferred: {} },
    ],
  };
  const router = await storefront("/search?q=молоко,яйца", (url) => {
    if (url.pathname === "/api/catalog/shopping-search") return Response.json(grouped);
    if (url.pathname === "/api/catalog/search") return Response.json({ ...list, preferred: {}, suggestion: null });
    return support(url);
  });
  await screen.findByText("Не нашли: Яйца");
  expect(screen.queryByRole("button", { name: /Сортировка/ })).toBeNull();
  const heading = await screen.findByRole("heading", { name: "Молоко" });
  const section = heading.closest("section");
  if (!section) throw Error("Нет группы");
  fireEvent.click(within(section).getByRole("button", { name: "Все" }));
  await waitFor(() => expect(router.state.location.search.q).toBe("молоко"));
  await screen.findByRole("button", { name: /Сортировка/ });
  await act(() => router.history.back());
  await screen.findByRole("heading", { name: "Молоко" });
  expect((screen.getByRole("textbox", { name: "Поиск товаров" }) as HTMLTextAreaElement).value).toBe("молоко,яйца");
});
it("А-29: скидочная пара и переход принадлежат preferred, прежняя фасовка в корзине её не заменяет", async () => {
  const sale = {
    ...list,
    preferred: { "product-01": "sku-01" },
    suggestion: null,
    version: "one",
    validUntil: null,
    offers: {
      ...offers,
      items: [
        { ...offers.items[0], priceMinor: 8000, oldPriceMinor: 10000 },
        { ...offers.items[1], priceMinor: 5000 },
      ],
    },
  };
  await storefront("/sales", (url) =>
    url.pathname === "/api/catalog/sales"
      ? Response.json(sale)
      : url.pathname === "/api/cart"
        ? Response.json({ ...filledCart, lines: [{ ...filledCart.lines[0], variantId: "sku-02", priceMinor: 5000 }] })
        : support(url),
  );
  const links = await screen.findAllByRole("link", { name: /Томаты/ });
  for (const link of links) expect(link.getAttribute("href")).toContain("variant=sku-01");
  expect(screen.getByText(/8\s000/)).toBeTruthy();
  expect(screen.getByText(/10\s000/).tagName).toBe("DEL");
});
it("А-36/38: после потери ответа восстанавливаются прежние тело и ключ, нового добавления до результата нет", async () => {
  const stored = {
    key: "r2-lost-reply",
    startedAt: Date.now(),
    input: {
      expectedRevision: 0,
      addItems: bundle.components.map(({ variantId, quantity }) => ({ variantId, quantity })),
    },
  };
  localStorage.setItem("korzina:korzina-demo-test2:bundle-attempt:v1", JSON.stringify(stored));
  const sent: { body: unknown; key: string | null }[] = [];
  await storefront("/bundles", (url, init) => {
    if (url.pathname === "/api/catalog/bundles")
      return Response.json({ items: [bundle], next: null, version: "one", validUntil: null });
    if (url.pathname === "/api/cart" && init?.method === "POST") {
      sent.push({ body: JSON.parse(String(init.body)), key: new Headers(init.headers).get("Idempotency-Key") });
      return Response.json({ ...filledCart, revision: 1 });
    }
    return support(url);
  });
  await screen.findByText("Завтрак дома");
  expect((screen.getByRole("button", { name: "Добавить" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Проверить результат" }));
  await waitFor(() => expect(sent).toEqual([{ body: stored.input, key: stored.key }]));
  await waitFor(() => expect(localStorage.getItem("korzina:korzina-demo-test2:bundle-attempt:v1")).toBeNull());
});

it("А-35: после лимита карточка показывает сравнимую серверную цену без обещания прежней выгоды", async () => {
  await storefront("/bundles", (url) => {
    if (url.pathname === "/api/catalog/bundles")
      return Response.json({ items: [bundle], next: null, version: "one", validUntil: null });
    if (url.pathname === "/api/cart")
      return Response.json({
        ...filledCart,
        adjustments: [
          {
            kind: "promotion",
            sourceId: bundle.id,
            label: "Завтрак",
            amount: -20000,
            groups: { type: "bundle", count: 2, possible: 2, limit: 2 },
          },
        ],
      });
    return support(url);
  });
  await screen.findByText("Лимит цены набора достигнут");
  expect(screen.queryByText(/60\s000/)).toBeNull();
  expect(screen.getByText(/70\s000/)).toBeTruthy();
  expect(document.querySelector(".r2-offers-bundle del")).toBeNull();
  expect((screen.getByRole("button", { name: "Добавить" }) as HTMLButtonElement).disabled).toBe(false);
});
