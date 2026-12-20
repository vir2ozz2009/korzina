import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { type Cart, cartContract } from "../../../shared/contracts/cart";
import { cartLine, filledCart, storefront } from "../../../testing/storefront";

const terms = {
  name: "Общий код",
  kind: "code" as const,
  code: "SAVE5",
  confirmed: false,
  publicInCart: true,
  scope: { type: "all" as const },
  discount: { type: "fixed" as const, value: 5000 },
};
const initial = cartContract.parse({
  ...filledCart,
  promo: {
    codes: {
      items: [
        { id: "save", terms, applicableNow: true, missingMinor: 0, savingsMinor: 5000 },
        {
          id: "later",
          terms: { ...terms, code: "LATER", minimumMinor: 80000 },
          applicableNow: false,
          missingMinor: 35000,
          savingsMinor: 5000,
        },
      ],
      applicableCount: 1,
    },
  },
});
function support(url: URL) {
  if (url.pathname === "/api/auth/contact") return Response.json({ phone: null, telegramLinked: false, region: "VN" });
  if (url.pathname === "/api/auth/guest") return Response.json({});
  if (url.pathname === "/api/receiving")
    return Response.json({
      receiving: { mode: "pickup" },
      pickup: { address: "Магазин" },
      acceptingOrders: true,
      revision: 1,
      savedAddresses: [],
      availability: null,
    });
  if (url.pathname === "/api/checkout/summary")
    return Response.json({ currency: "VND", acceptingOrders: true, shortMinor: 0, minimumMinor: 0, totalMinor: 45000 });
  return new Response(null, { status: 404 });
}
it("A08/12/18/23: inline input and server count open codes only, select uses the existing command without an extra list/cart read", async () => {
  let cart: Cart = initial;
  const reads: string[] = [],
    commands: unknown[] = [];
  await storefront("/cart", (url, init) => {
    if (init?.method !== "POST") reads.push(url.pathname);
    if (url.pathname !== "/api/cart") return support(url);
    if (init?.method === "POST") {
      const input = JSON.parse(String(init.body));
      commands.push(input);
      cart = {
        ...initial,
        revision: 2,
        totalMinor: initial.totalMinor - 5000,
        adjustments: [{ kind: "promotion", sourceId: "save", label: "Промокод", code: "SAVE5", amount: -5000 }],
        promo: { ...initial.promo, code: "SAVE5", reason: "applied" },
      };
    }
    return Response.json(cart);
  });
  const input = await screen.findByRole("textbox", { name: "Промокод" });
  fireEvent.change(input, { target: { value: "DRAFT" } });
  fireEvent.click(await screen.findByRole("button", { name: "Ваши промокоды: 1 подходят сейчас" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Ваши промокоды" }));
  expect(dialog.queryByRole("textbox")).toBeNull();
  expect(dialog.getByText(/ещё/)).toBeTruthy();
  fireEvent.click(dialog.getByRole("button", { name: /SAVE5/ }));
  await screen.findByRole("button", { name: "Снять промокод" });
  expect(commands).toEqual([{ promoAction: "apply", code: "SAVE5", expectedRevision: 1 }]);
  expect(reads.filter((path) => path === "/api/cart")).toHaveLength(1);
  expect(reads).not.toContain("/api/cart/promotions");
  expect(screen.getByRole("region", { name: "Итог заказа" }).textContent).toContain("Промокод");
});
it("A19: open list reports a read failure with retry, preserving the manual input and returning focus", async () => {
  let fail = false;
  const router = await storefront("/cart", (url) => {
    if (url.pathname !== "/api/cart") return support(url);
    if (fail) throw new TypeError("Offline");
    return Response.json(initial);
  });
  const input = await screen.findByRole<HTMLInputElement>("textbox", { name: "Промокод" });
  fireEvent.change(input, { target: { value: "KEEP" } });
  fireEvent.click(await screen.findByRole("button", { name: /Ваши промокоды:/ }));
  const dialog = within(await screen.findByRole("dialog"));
  fail = true;
  await router.options.context.qc.refetchQueries({ queryKey: ["shop", "korzina-demo-test2", "cart"], exact: true });
  await waitFor(() => expect(dialog.getByText("Не удалось загрузить промокоды")).toBeTruthy());
  fail = false;
  fireEvent.click(dialog.getByRole("button", { name: "Повторить" }));
  await waitFor(() => expect(dialog.queryByText("Не удалось загрузить промокоды")).toBeNull());
  fireEvent.click(dialog.getByRole("button", { name: "Закрыть" }));
  expect(input.value).toBe("KEEP");
});

it("D-B1-Q2-01: a saved code stays editable and removable below threshold; removal clears its goal and survives a cart read", async () => {
  const minimum = /Добавьте подходящих товаров ещё на 20\s*000\s*₫/;
  let quantity = 5;
  let code: string | undefined;
  let revision = 1;
  const commands: unknown[] = [];
  const cart = (): Cart => {
    const applied = !!code && quantity >= 5;
    const itemsMinor = quantity * 45000;
    return {
      ...filledCart,
      revision,
      count: quantity,
      itemsMinor,
      totalMinor: itemsMinor - (applied ? 22500 : 0),
      lines: [{ ...cartLine, quantity, stock: null }],
      adjustments: applied ? [{ kind: "promotion", sourceId: "next", label: "Промокод", code, amount: -22500 }] : [],
      promo: code
        ? {
            code,
            reason: applied ? "applied" : "minimum",
            ...(!applied && {
              missingMinor: 20000,
              hint: { type: "code", missingMinor: 20000, label: "10%" },
            }),
          }
        : {},
    };
  };
  const router = await storefront("/cart", (url, init) => {
    if (url.pathname === "/api/checkout/summary")
      return Response.json({
        ...cart(),
        hint: cart().promo?.hint,
        acceptingOrders: true,
        minimumMinor: 0,
        shortMinor: 0,
      });
    if (url.pathname !== "/api/cart") return support(url);
    if (init?.method === "POST") {
      const input = JSON.parse(String(init.body));
      commands.push(input);
      expect(input.expectedRevision).toBe(revision);
      if (input.promoAction === "apply") code = input.code;
      else if (input.promoAction === "remove") code = undefined;
      else quantity = input.quantity;
      revision++;
    }
    return Response.json(cart());
  });
  const field = await screen.findByRole<HTMLInputElement>("textbox", { name: "Промокод" });
  fireEvent.change(field, { target: { value: "B1NEXT" } });
  fireEvent.click(screen.getByRole("button", { name: "Применить" }));
  await screen.findByRole("button", { name: "Снять промокод" });
  const changeQuantity = async (name: string) => {
    const button = await screen.findByRole<HTMLButtonElement>("button", { name });
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(router.options.context.qc.isMutating()).toBe(0));
  };
  await changeQuantity("Уменьшить количество");
  expect((await screen.findByRole<HTMLInputElement>("textbox", { name: "Промокод" })).value).toBe("B1NEXT");
  expect(await screen.findAllByText(minimum)).toHaveLength(1);
  expect(screen.queryByRole("region", { name: "Добор" })).toBeNull();
  await changeQuantity("Увеличить количество");
  await screen.findByRole("button", { name: "Снять промокод" });
  expect(screen.queryByText(minimum)).toBeNull();
  await changeQuantity("Уменьшить количество");
  const remove = await screen.findByRole<HTMLButtonElement>("button", { name: "Снять промокод" });
  await waitFor(() => expect(remove.disabled).toBe(false));
  fireEvent.click(remove);
  await waitFor(() => expect(screen.queryByText(minimum)).toBeNull());
  expect(commands.at(-1)).toEqual({ promoAction: "remove", expectedRevision: 5 });
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Промокод" }).value).toBe("");
  await changeQuantity("Увеличить количество");
  await router.options.context.qc.refetchQueries({ queryKey: ["shop", "korzina-demo-test2", "cart"], exact: true });
  expect(screen.queryByRole("button", { name: "Снять промокод" })).toBeNull();
  expect(screen.queryByText(minimum)).toBeNull();
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Промокод" }).value).toBe("");
  expect(cart().adjustments).toEqual([]);
});
