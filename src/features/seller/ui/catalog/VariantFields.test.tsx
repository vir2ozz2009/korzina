import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { VariantFields, variantDraft } from "./VariantFields";

afterEach(cleanup);
function Form({ promo = false, heading = false }: { promo?: boolean; heading?: boolean }) {
  const [row, patch] = useState({ ...variantDraft("VND"), unlimited: true, price: "80" });
  return (
    <VariantFields
      row={row}
      patch={(value) => patch({ ...row, ...value })}
      promoHeading={heading ? <span>Фасовка</span> : undefined}
      multiple={false}
      disabled={false}
      promotion={
        promo
          ? { currency: "VND", zone: "UTC", product: { name: "Учебный товар" }, save: vi.fn(), busy: false }
          : undefined
      }
    />
  );
}
it.each([false, true])("BUG-005: price labels preserve 100/80 values, promo=%s", async (promo) => {
  render(<Form promo={promo} />);
  expect(screen.getByLabelText("Цена", { exact: true })).toHaveProperty("value", "80");
  fireEvent.change(screen.getByLabelText("Цена без скидки", { exact: true }), { target: { value: "100" } });
  expect(screen.getByLabelText("Цена со скидкой", { exact: true })).toHaveProperty("value", "80");
  expect(screen.getByLabelText("Цена без скидки", { exact: true })).toHaveProperty("value", "100");
  if (promo) {
    fireEvent.click(screen.getByRole("button", { name: "Как увидит покупатель" }));
    const preview = within(await screen.findByRole("dialog", { name: "Как увидит покупатель" }));
    const confirmation = within(
      preview.getByRole("heading", { name: "Перед сохранением" }).parentElement as HTMLElement,
    );
    expect(confirmation.getByText("Цена без скидки").nextElementSibling?.textContent).toContain("100");
    expect(confirmation.getByText("Цена со скидкой").nextElementSibling?.textContent).toContain("80");
    const product = within(preview.getByRole("heading", { name: "Карточка товара" }).parentElement as HTMLElement);
    for (const moment of ["before", "during", "after"]) {
      fireEvent.change(preview.getByLabelText("Когда смотрит покупатель"), { target: { value: moment } });
      expect(product.getByText(moment === "during" ? "80" : "100", { exact: false })).toBeTruthy();
      expect(product.queryByText("80", { exact: false }) !== null).toBe(moment === "during");
    }
  }
});

it("BUG-005: direct variant entry without a discount keeps the ordinary price label", () => {
  render(<Form promo heading />);
  expect(screen.getByLabelText("Цена", { exact: true })).toHaveProperty("value", "80");
  expect(screen.queryByText(/ниже цены без скидки/)).toBeNull();
});
