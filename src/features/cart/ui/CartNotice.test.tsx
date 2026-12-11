import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { filledCart } from "../../../testing/storefront";
import { CartNotice } from "./CartNotice";

it("IMP-072: нет сравнения прежней и текущей суммы при пересчёте любимой цены", () => {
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
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByText(/110/)).toBeNull();
});
