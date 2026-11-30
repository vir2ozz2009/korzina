import { cleanup, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { PromoList } from "./PromoList";

afterEach(cleanup);
it("shows the value, expiry and personal status in the common list", () => {
  const props = {
    data: {
      offers: [
        {
          id: "o1",
          terms: { kind: "automatic", discount: { type: "fixed", value: 5000 }, throughDate: "2026-12-15" },
          personalListing: { recipientName: "Анна", status: "active" },
        },
      ],
      prices: [],
      nextOffset: null,
    },
    kind: "",
    status: "",
    offset: 0,
    currency: "VND",
    customerQuery: "",
    customerFiltered: false,
    setKind: vi.fn(),
    setStatus: vi.fn(),
    setOffset: vi.fn(),
    create: vi.fn(),
    open: vi.fn(),
    openProduct: vi.fn(),
    openPersonalOffer: vi.fn(),
    searchCustomer: vi.fn(),
    clearCustomer: vi.fn(),
  } as unknown as ComponentProps<typeof PromoList>;
  render(<PromoList {...props} />);
  const card = screen.getByRole("button", { name: /Личное · Анна/ });
  expect(card.textContent).toMatch(/5\s*000/);
  expect(card.textContent).toContain("15.12.2026");
  expect(card.textContent).toContain("Действует");
});
