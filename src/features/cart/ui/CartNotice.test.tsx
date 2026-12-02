import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { formatMinor } from "../../../shared/money";
import { filledCart } from "../../../testing/storefront";
import { CartNotice } from "./CartNotice";

it("FIX1 показывает обе суммы с платной доставкой при пересчёте любимой цены", () => {
  const review = { beforeMinor: 11000, includesDelivery: true as const, changes: [] };
  render(
    <CartNotice
      cart={{
        ...filledCart,
        currency: "RUB",
        totalMinor: 10000,
        delivery: { baseMinor: 3000, feeMinor: 3000 },
        review,
      }}
      checking={false}
      error={false}
      confirmed={false}
      retry={() => {}}
    />,
  );
  expect(screen.getByRole("status").querySelector("del")?.textContent).toBe(formatMinor(11000, "RUB"));
  expect(screen.getByRole("status").querySelector("strong")?.textContent).toBe(formatMinor(13000, "RUB"));
});
