import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeAll, expect, it } from "vitest";
import { cartContract } from "../../../shared/contracts/cart";
import { cartLine, filledCart, preloadStorefrontRoutes, storefront } from "../../../testing/storefront";

beforeAll(() => preloadStorefrontRoutes("/cart"));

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
  fireEvent.click(await screen.findByRole("button", { name: "Доступные акции" }));
  fireEvent.click(await screen.findByRole("radio", { name: /5%/ }));
  await waitFor(() => expect(commands).toHaveLength(1));
  expect(commands[0]).toMatchObject({ personalOfferId: "500", expectedRevision: 1 });
  fireEvent.click(await screen.findByRole("radio", { name: "Выгоднее автоматически" }));
  await waitFor(() => expect(commands).toHaveLength(2));
  expect(commands[1]).toMatchObject({ personalOfferId: null, expectedRevision: 2 });
});
