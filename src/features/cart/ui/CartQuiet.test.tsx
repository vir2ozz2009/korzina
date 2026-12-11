import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeAll, expect, it } from "vitest";
import { formatMinor } from "../../../shared/money";
import { filledCart, preloadStorefrontRoutes, storefront } from "../../../testing/storefront";

beforeAll(() => preloadStorefrontRoutes("/cart"));
const button = (name: RegExp | string) => screen.getByRole<HTMLButtonElement>("button", { name });
function reply() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function purchaseSupport(url: URL) {
  switch (url.pathname) {
    case "/api/auth/contact":
      return Response.json({ phone: "+84912345678", telegramLinked: false, region: "VN" });
    case "/api/auth/guest":
      return Response.json({});
    case "/api/receiving":
      return Response.json({
        receiving: { mode: "pickup" },
        pickup: { address: "Магазин" },
        acceptingOrders: true,
        revision: 1,
        savedAddresses: [],
        availability: null,
      });
    case "/api/checkout/summary":
      return Response.json({ currency: "VND", acceptingOrders: true, shortMinor: 0, totalMinor: 45000 });
    default:
      return new Response(null, { status: 404 });
  }
}

it("13.2: фоновые запросы и новый summary сохраняют итоги и блокируют переход до ответа", async () => {
  let delayed = false;
  const cartReply = reply();
  const summaryReply = reply();
  const router = await storefront("/cart", (url) => {
    if (url.pathname === "/api/cart") return delayed ? cartReply.promise : Response.json(filledCart);
    if (url.pathname === "/api/checkout/summary" && delayed) return summaryReply.promise;
    return purchaseSupport(url);
  });
  const next = await screen.findByRole<HTMLButtonElement>("button", { name: /^К оформлению/ });
  await waitFor(() => expect(next.disabled).toBe(false));
  const amount = next.textContent;
  delayed = true;
  void router.options.context.qc.refetchQueries({ queryKey: ["shop", "korzina-demo-test2", "cart"] });
  await waitFor(() => expect(next.disabled).toBe(true));
  expect(screen.queryByText("Проверяем корзину…")).toBeNull();
  expect(button(/^К оформлению/).textContent).toBe(amount);
  cartReply.resolve(Response.json({ ...filledCart, revision: 2 }));
  await waitFor(() =>
    expect(router.options.context.qc.isFetching({ queryKey: ["shop", "korzina-demo-test2", "cart"] })).toBe(0),
  );
  expect(button(/^К оформлению/).disabled).toBe(true);
  expect(button(/^К оформлению/).textContent).toBe(amount);
  summaryReply.resolve(Response.json({ currency: "VND", acceptingOrders: true, shortMinor: 0, totalMinor: 55000 }));
  await waitFor(() => expect(button(/^К оформлению/).disabled).toBe(false));
  expect(button(/^К оформлению/).textContent).toContain(formatMinor(55000, "VND"));
});

it("13.2: сохранённая корзина не показывает плашку при входе, review не блокирует обычный переход", async () => {
  localStorage.setItem("korzina/cart/v1/korzina-demo-test2", JSON.stringify(filledCart));
  const fresh = reply();
  await storefront("/cart", (url) => (url.pathname === "/api/cart" ? fresh.promise : purchaseSupport(url)));
  await screen.findByRole("button", { name: "Удалить Томаты" });
  expect(screen.queryByText("Проверяем корзину…")).toBeNull();
  expect((await screen.findByRole<HTMLButtonElement>("button", { name: /^К оформлению/ })).disabled).toBe(true);
  fresh.resolve(Response.json({ ...filledCart, review: { beforeMinor: 40000, changes: [] } }));
  await waitFor(() => expect(button(/^К оформлению/).disabled).toBe(false));
  expect(screen.queryByText("В корзине изменились условия")).toBeNull();
  expect(screen.queryByRole("button", { name: "Принять изменения" })).toBeNull();
});

it("13.2: переключение получения блокирует прежнюю кнопку уже во время сохранения", async () => {
  const save = reply();
  let pickup = false;
  await storefront("/cart", (url, init) => {
    if (url.pathname === "/api/cart") return Response.json({ ...filledCart, revision: pickup ? 2 : 1 });
    if (url.pathname === "/api/receiving") {
      if (init?.method === "POST") return save.promise;
      return Response.json({
        receiving: pickup ? { mode: "pickup" } : { mode: "delivery", address: "Учебный адрес" },
        pickup: { address: "Магазин" },
        delivery: { mode: "text", payee: "shop" },
        acceptingOrders: true,
        revision: pickup ? 2 : 1,
        savedAddresses: [],
        availability: pickup
          ? null
          : { mode: "delivery", available: true, payee: "shop", tariff: "fixed", feeMinor: 10000 },
      });
    }
    return purchaseSupport(url);
  });
  const next = await screen.findByRole<HTMLButtonElement>("button", { name: /^К оформлению/ });
  await waitFor(() => expect(next.disabled).toBe(false));
  const text = next.textContent;
  fireEvent.click(screen.getByRole("button", { name: "Самовывоз" }));
  await waitFor(() => expect(button(/^К оформлению/).disabled).toBe(true));
  expect(button(/^К оформлению/).textContent).toBe(text);
  expect(screen.queryByText("Проверяем корзину…")).toBeNull();
  pickup = true;
  save.resolve(Response.json({ receiving: { mode: "pickup" }, availability: null, revision: 2 }));
  await waitFor(() => expect(button(/^К оформлению/).disabled).toBe(false));
});
