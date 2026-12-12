import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { type Cart, cartContract } from "../../../shared/contracts/cart";
import { filledCart, storefront } from "../../../testing/storefront";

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
