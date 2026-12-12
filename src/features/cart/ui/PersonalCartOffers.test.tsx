import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, expect, it } from "vitest";
import { cartContract } from "../../../shared/contracts/cart";
import { cartLine, filledCart, preloadStorefrontRoutes, storefront } from "../../../testing/storefront";

beforeAll(() => preloadStorefrontRoutes("/cart"));

it("opens personal offers from the referral card without treating the click as a public promotion ID", async () => {
  const commands: unknown[] = [];
  const cart = cartContract.parse({
    ...filledCart,
    totalMinor: 25000,
    promo: {},
    adjustments: [{ kind: "promotion", sourceId: "referral-discount", label: "За приглашение", amount: -20000 }],
  });
  await storefront("/cart", (url, init) => {
    if (init?.method === "POST") commands.push(url.pathname);
    switch (url.pathname) {
      case "/api/cart":
        return Response.json(cart);
      case "/api/cart/personal-offers":
        return Response.json([
          {
            id: "referral-discount",
            source: "referral",
            discount: { type: "fixed", value: 20000 },
            scope: { type: "all" },
            minimumMinor: 0,
            expiresAt: null,
            savingsMinor: 20000,
            reason: null,
          },
        ]);
      case "/api/cart/promotions":
        return Response.json([]);
      case "/api/auth/contact":
        return Response.json({ phone: null, telegramLinked: true, region: "VN" });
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
        return Response.json({ currency: "VND", acceptingOrders: true, shortMinor: 0, totalMinor: 25000 });
      default:
        return new Response(null, { status: 404 });
    }
  });
  const trigger = await screen.findByRole("button", { name: "Выбрать предложение" });
  await waitFor(() => expect(trigger.hasAttribute("disabled")).toBe(false));
  fireEvent.click(trigger);
  const sheet = await screen.findByRole("dialog");
  expect(sheet.textContent).toContain("Личная скидка");
  const dialog = within(sheet);
  expect(dialog.getByRole("group", { name: "Личная скидка" })).toBeTruthy();
  expect(dialog.getByRole("radio", { name: "Выгоднее автоматически" })).toBeTruthy();
  expect(dialog.getByRole("radio", { name: /За приглашение.*20.*Применена/ })).toBeTruthy();
  expect(screen.queryByText("Акция больше недоступна. Проверьте условия.")).toBeNull();
  expect(commands).toEqual([]);
});

it("allows switching from the automatic personal discount to another and back", async () => {
  const commands: unknown[] = [];
  let selected: string | null = null;
  let revision = 1;
  const cart = () =>
    cartContract.parse({
      ...filledCart,
      revision,
      itemsMinor: 100000,
      totalMinor: selected ? 95000 : 90000,
      lines: [{ ...cartLine, priceMinor: 100000, totalMinor: selected ? 95000 : 90000 }],
      promo: { selectedPersonalId: selected },
      adjustments: [],
    });
  await storefront("/cart", (url, init) => {
    switch (url.pathname) {
      case "/api/cart":
        if (init?.method === "POST") {
          const input = JSON.parse(String(init.body));
          commands.push(input);
          selected = input.personalOfferId;
          revision++;
        }
        return Response.json(cart());
      case "/api/cart/personal-offers":
        return Response.json(
          [500, 1000].map((value) => ({
            id: String(value),
            source: "referral",
            discount: { type: "percent", value },
            scope: { type: "all" },
            minimumMinor: 0,
            expiresAt: null,
            savingsMinor: value === 500 ? 5000 : 10000,
            reason: null,
          })),
        );
      case "/api/cart/promotions":
        return Response.json([]);
      case "/api/auth/contact":
        return Response.json({ phone: "+84912345678", telegramLinked: true, region: "VN" });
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
        return Response.json({
          currency: "VND",
          acceptingOrders: true,
          shortMinor: 0,
          totalMinor: selected ? 95000 : 90000,
        });
      default:
        return new Response(null, { status: 404 });
    }
  });
  fireEvent.click(await screen.findByRole("button", { name: "Выбрать предложение" }));
  fireEvent.click(await screen.findByRole("radio", { name: /5%/ }));
  await waitFor(() => expect(commands).toHaveLength(1));
  expect(commands[0]).toMatchObject({ personalOfferId: "500", expectedRevision: 1 });
  fireEvent.click(await screen.findByRole("radio", { name: "Выгоднее автоматически" }));
  await waitFor(() => expect(commands).toHaveLength(2));
  expect(commands[1]).toMatchObject({ personalOfferId: null, expectedRevision: 2 });
});
