import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import type { Cart } from "../../../shared/contracts/cart";
import { cartLine, filledCart, storefront } from "../../../testing/storefront";

it("BUG-038/037: twenty quantity commands agree with the server, return the goal below threshold and recover from 429", async () => {
  let cart: Cart = { ...filledCart, lines: [{ ...cartLine, stock: 30 }] };
  const reads: string[] = [];
  const commands: { quantity: number; expectedRevision: number }[] = [];
  let fail = false;
  const router = await storefront("/cart", (url, init) => {
    if (init?.method !== "POST") reads.push(url.pathname);
    switch (url.pathname) {
      case "/api/cart": {
        if (init?.method !== "POST") return Response.json(cart);
        const input = JSON.parse(String(init.body));
        commands.push(input);
        expect(input.expectedRevision).toBe(cart.revision);
        if (fail)
          return Response.json(
            { error: { code: "RATE_LIMITED", message: "Слишком много запросов. Попробуйте позже" } },
            { status: 429 },
          );
        const total = input.quantity * cartLine.priceMinor;
        cart = {
          ...cart,
          revision: cart.revision + 1,
          count: input.quantity,
          totalMinor: total,
          lines: [{ ...cart.lines[0], quantity: input.quantity }],
          promo: { hint: total < 500000 ? { missingMinor: 500000 - total, label: "5%", type: "discount" } : undefined },
        };
        return Response.json(cart);
      }
      case "/api/auth/guest":
        return Response.json({});
      case "/api/auth/contact":
        return Response.json({ phone: null, telegramLinked: true, region: "VN" });
      case "/api/regular-orders":
        return Response.json({ telegram: true, program: { active: false }, selection: null });
      case "/api/receiving":
        return Response.json({
          revision: cart.revision,
          receiving: { mode: "pickup" },
          pickup: { address: "Магазин" },
          savedAddresses: [],
          acceptingOrders: true,
          availability: null,
        });
      case "/api/checkout/summary":
        return Response.json({
          currency: "VND",
          minimumMinor: 0,
          shortMinor: 0,
          acceptingOrders: true,
          totalMinor: cart.totalMinor,
          revision: cart.revision,
          hint: cart.promo?.hint,
        });
      default:
        return new Response(null, { status: 404 });
    }
  });
  const plus = await screen.findByRole<HTMLButtonElement>("button", { name: "Увеличить количество" });
  const next = await screen.findByRole<HTMLButtonElement>("button", { name: /^К оформлению/ });
  let count = 0;
  for (const name of [...Array(12).fill("Увеличить количество"), ...Array(8).fill("Уменьшить количество")]) {
    await waitFor(() => expect(next.disabled || plus.disabled).toBe(false), { interval: 5 });
    count++;
    fireEvent.click(screen.getByRole("button", { name }));
    await waitFor(() => expect(commands).toHaveLength(count), { interval: 5 });
    await waitFor(() => expect(router.options.context.qc.isMutating()).toBe(0), { interval: 5 });
    await waitFor(() => expect(next.disabled || plus.disabled).toBe(false), { interval: 5 });
  }
  expect(commands).toHaveLength(20);
  expect(cart.count).toBe(5);
  expect((await screen.findByText(/Ещё.*скидка 5%/)).textContent).toContain("275");
  expect(reads.filter((path) => path === "/api/cart")).toHaveLength(1);
  expect(reads.filter((path) => path === "/api/regular-orders")).toHaveLength(1);
  fail = true;
  fireEvent.click(plus);
  await screen.findByText("Слишком много запросов. Попробуйте позже");
  await waitFor(() => expect(plus.disabled).toBe(false));
  fail = false;
  for (let i = 0; i < 10; i++) fireEvent.click(plus);
  await waitFor(() => expect(cart.count).toBe(6));
  await waitFor(() => expect(next.disabled).toBe(false));
  expect(commands.at(-1)?.quantity).toBe(6);
  expect(commands).toHaveLength(22);
  expect(reads.filter((path) => path === "/api/checkout/summary")).toHaveLength(22);
  expect(reads.filter((path) => path === "/api/receiving")).toHaveLength(1);
}, 5000);
