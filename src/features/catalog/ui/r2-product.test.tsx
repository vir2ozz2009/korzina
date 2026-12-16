import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";
import { cartLine, emptyCart, list, preloadStorefrontRoutes, product, storefront } from "../../../testing/storefront";

beforeAll(() => preloadStorefrontRoutes("/p/$id", "/catalog", "/bundles"));
const support = (url: URL) => {
  if (url.pathname === "/api/auth/contact") return Response.json({ phone: null, telegramLinked: false, region: "VN" });
  if (url.pathname === "/api/auth/guest") return Response.json({});
  if (url.pathname === "/api/catalog/offer-signals")
    return Response.json({ sale: false, bundles: false, version: "1", validUntil: null });
  return new Response(null, { status: 404 });
};
it("Т-05–08/10/11: выбранный SKU, серверная сумма, полные сведения и недоступность без пустой покупки", async () => {
  const data = {
    ...product,
    description: "Полное описание без обрезки.",
    ingredients: "Томаты.",
    storageNotes: "В прохладном месте.",
    variants: [product.variants[0], { ...product.variants[1], stock: 0, available: false }],
  };
  const cart = {
    ...emptyCart,
    revision: 4,
    count: 3,
    totalMinor: 120000,
    lines: [{ ...cartLine, quantity: 3, totalMinor: 120000 }],
  };
  const router = await storefront("/p/product-01?variant=sku-01", (url) => {
    if (url.pathname === "/api/catalog/products/product-01") return Response.json(data);
    if (url.pathname === "/api/cart") return Response.json(cart);
    return support(url);
  });
  const output = await screen.findByText(/3 шт. · 500 г/);
  expect(output.textContent).toContain("120");
  expect(output.textContent).not.toContain("135");
  expect(await screen.findAllByText("Полное описание без обрезки.")).toHaveLength(1);
  expect(screen.getByRole("heading", { name: "Состав" })).toBeTruthy();
  expect(screen.queryByText(/Подробнее/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /1 кг ·.*нет/ }));
  await screen.findByText("Нет в наличии");
  expect(screen.queryByRole("button", { name: "Добавить в корзину" })).toBeNull();
  expect(screen.queryByLabelText("В корзине")).toBeNull();
  await act(() => router.navigate({ to: "/p/$id/details", params: { id: "product-01" } }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/p/product-01"));
  expect(screen.getAllByText("Томаты.")).toHaveLength(1);
});
it.each([120000, 160000, 20000, 18000])(
  "Т-06/07: подпись ровно серверные %i, без повторного расчёта корректировок",
  async (totalMinor) => {
    await storefront("/p/product-01", (url) => {
      if (url.pathname === "/api/catalog/products/product-01")
        return Response.json({ ...product, variants: [product.variants[0]] });
      if (url.pathname === "/api/cart")
        return Response.json({
          ...emptyCart,
          revision: 1,
          count: 2,
          totalMinor,
          lines: [{ ...cartLine, quantity: 2, totalMinor }],
        });
      return support(url);
    });
    const output = await screen.findByLabelText("В корзине");
    expect(output.textContent?.replace(/\s/g, "")).toBe(
      `2шт.·500г${totalMinor.toLocaleString("ru-RU")}₫`.replace(/\s/g, ""),
    );
    expect(screen.queryByRole("group", { name: /^(?:Фасовки|Выберите фасовку)$/ })).toBeNull();
    expect(screen.getByText("· 500 г")).toBeTruthy();
  },
);
it("Т-01–03: две фасовки, смешанная корзина, повторное открытие числа без общего минуса", async () => {
  let cart = { ...emptyCart, lines: [] as typeof emptyCart.lines };
  const commands: Record<string, unknown>[] = [];
  await storefront("/catalog", (url, init) => {
    if (url.pathname === "/api/catalog/page") return Response.json(list);
    if (url.pathname === "/api/catalog/products/product-01") return Response.json(product);
    if (url.pathname === "/api/cart") {
      if (init?.method === "POST") {
        const body = JSON.parse(init.body as string);
        commands.push(body);
        const lines = cart.lines.filter((line) => line.variantId !== body.variantId);
        if (body.quantity)
          lines.push({
            ...cartLine,
            variantId: body.variantId,
            quantity: body.quantity,
            totalMinor: 45000 * body.quantity,
          });
        cart = { ...cart, revision: cart.revision + 1, lines, count: lines.reduce((n, line) => n + line.quantity, 0) };
      }
      return Response.json(cart);
    }
    return support(url);
  });
  const tile = await screen.findByRole("article");
  fireEvent.click(await within(tile).findByRole("button", { name: "Выбрать фасовку: Томаты" }));
  const dialog = await screen.findByRole("dialog", { name: /^(?:Фасовки|Выберите фасовку)$/ });
  fireEvent.click(await within(dialog).findByRole("button", { name: "Добавить 500 г" }));
  await within(dialog).findByLabelText("В корзине");
  fireEvent.click(within(dialog).getByRole("button", { name: "Добавить одну штуку" }));
  await waitFor(() => expect(cart.count).toBe(2));
  await waitFor(() =>
    expect((within(dialog).getByRole("button", { name: "Добавить 1 кг" }) as HTMLButtonElement).disabled).toBe(false),
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Добавить 1 кг" }));
  await waitFor(() => expect(cart.count).toBe(3));
  expect(cart.lines.map((line) => line.quantity)).toEqual([2, 1]);
  fireEvent.click(within(dialog).getByRole("button", { name: /^Закрыть(?: выбор фасовки)?$/ }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const choose = within(tile).getByRole("button", { name: "Выбрать фасовку: Томаты" });
  expect(choose.textContent).toBe("3");
  fireEvent.click(choose);
  expect(await screen.findByRole("dialog")).toBeTruthy();
  expect(within(tile).queryByRole("button", { name: /^Уменьшить/ })).toBeNull();
  expect(commands).toHaveLength(3);
});
it("Т-17/18/23: N+M добирает только выбранный SKU; неизвестный результат сохраняет тело/ключ после reload", async () => {
  const calls: { key: string | null; body: Record<string, unknown> }[] = [];
  const data = {
    ...product,
    variants: product.variants.map((v) => ({
      ...v,
      stock: 10,
      groupPromos: [{ type: "gift", id: "gift", buy: 2, gift: 1 }],
    })),
  };
  let succeed = false;
  const handler = (url: URL, init?: RequestInit) => {
    if (url.pathname === "/api/catalog/products/product-01") return Response.json(data);
    if (url.pathname === "/api/cart") {
      if (init?.method === "POST") {
        calls.push({ key: new Headers(init.headers).get("Idempotency-Key"), body: JSON.parse(init.body as string) });
        return succeed ? Response.json({ ...emptyCart, revision: 3 }) : new Response(null, { status: 503 });
      }
      return Response.json({
        ...emptyCart,
        revision: 2,
        count: 3,
        lines: [
          { ...cartLine, quantity: 1, totalMinor: 45000 },
          { ...cartLine, variantId: "sku-02", quantity: 2, totalMinor: 90000 },
        ],
      });
    }
    return support(url);
  };
  await storefront("/p/product-01?variant=sku-01", handler);
  const button = await screen.findByRole("button", { name: "Добавить ещё 2 шт." });
  fireEvent.click(button);
  await screen.findByRole("button", { name: "Проверить результат" });
  await waitFor(() => expect(calls.length).toBeGreaterThan(0));
  const first = calls[0];
  expect(first.body).toEqual({ addItems: [{ variantId: "sku-01", quantity: 2 }], expectedRevision: 2 });
  expect(first.key).toBeTruthy();
  await waitFor(
    () =>
      expect((screen.getByRole("button", { name: "Проверить результат" }) as HTMLButtonElement).disabled).toBe(false),
    { timeout: 2500 },
  );
  cleanup();
  succeed = true;
  await storefront("/p/product-01?variant=sku-01", handler);
  fireEvent.click(await screen.findByRole("button", { name: "Проверить результат" }));
  await waitFor(() => expect(localStorage.getItem("korzina:korzina-demo-test2:bundle-attempt:v1")).toBeNull());
  expect(calls.every((call) => JSON.stringify(call) === JSON.stringify(first))).toBe(true);
}, 4000);
it.each([false, true])(
  "Т-15: точный набор за первой страницей, исчезновение=%s, возврат к своей фасовке",
  async (missing) => {
    const target = {
      id: "target",
      type: "bundle" as const,
      name: "С огурцами",
      priceMinor: 60000,
      comparisonMinor: 71000,
      limit: 2,
      components: [],
    };
    const bundle = { ...target, revision: 1, currency: "VND", limit: 2 };
    const calls: string[] = [];
    const router = await storefront("/p/product-01?variant=sku-02", (url) => {
      if (url.pathname === "/api/catalog/products/product-01")
        return Response.json({
          ...product,
          variants: product.variants.map((v) => ({
            ...v,
            groupPromos: [target, { ...target, id: "coded", code: "SECRET" }],
          })),
        });
      if (url.pathname === "/api/cart") return Response.json(emptyCart);
      if (url.pathname === "/api/catalog/bundles") {
        calls.push(url.searchParams.get("cursor") ?? "first");
        return Response.json({
          version: "1",
          validUntil: null,
          items: url.searchParams.has("cursor")
            ? missing
              ? []
              : [bundle]
            : [{ ...bundle, id: "other", name: "Другой" }],
          next: url.searchParams.has("cursor") ? null : "next",
        });
      }
      return support(url);
    });
    await screen.findByText("С огурцами —");
    expect(screen.getAllByRole("button", { name: "Набор ›" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Набор ›" }));
    if (missing) await screen.findByText("Акция больше недоступна");
    else await screen.findByRole("heading", { name: "С огурцами" });
    expect(calls.filter((cursor) => cursor === "next")).toHaveLength(1);
    expect(router.state.location.search).toMatchObject({ offer: "target" });
    await act(() => router.history.back());
    await waitFor(() => expect(router.state.location.pathname).toBe("/p/product-01"));
    expect(router.state.location.search).toMatchObject({ variant: "sku-02" });
  },
);
it("П-12: недоступное хранилище останавливает относительное добавление до команды", async () => {
  let commands = 0;
  await storefront("/p/product-01?variant=sku-01", (url, init) => {
    if (url.pathname === "/api/catalog/products/product-01")
      return Response.json({
        ...product,
        variants: [{ ...product.variants[0], groupPromos: [{ type: "gift", id: "gift", buy: 2, gift: 1 }] }],
      });
    if (url.pathname === "/api/cart") {
      if (init?.method === "POST") commands++;
      return Response.json(emptyCart);
    }
    return support(url);
  });
  const button = await screen.findByRole("button", { name: "Добавить ещё 3 шт." });
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  const storage = vi.spyOn(localStorage, "setItem").mockImplementation(() => {
    throw new Error("Storage disabled");
  });
  try {
    fireEvent.click(button);
    await screen.findByText("Не удалось сохранить добавление. Проверьте настройки браузера");
    expect(commands).toBe(0);
  } finally {
    storage.mockRestore();
  }
});
