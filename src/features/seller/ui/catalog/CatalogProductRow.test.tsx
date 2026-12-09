import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { SellerProductRow } from "../../../../shared/contracts/seller-catalog";
import { CatalogProductActions } from "./CatalogProductActions";
import { CatalogProductRow } from "./CatalogProductRow";

afterEach(cleanup);
const base: SellerProductRow = {
  id: "p",
  name: "Томаты на ветке",
  image: null,
  priceMinor: 45000,
  variantCount: 4,
  stock: null,
  status: "selling",
  salePause: null,
  revision: 1,
  rating: { enabled: true, count: 12, average: 4.8 },
};
it("СП-02: stock boundaries, status precedence, rating rights, and row actions keep independent targets", () => {
  for (const stock of [0, 1, 5, 6, null]) {
    const onOpen = vi.fn(),
      reviews = vi.fn(),
      sale = vi.fn();
    const row = { ...base, stock };
    const view = render(
      <CatalogProductRow
        row={row}
        currency="VND"
        canWrite
        selecting={false}
        selected={false}
        onSelect={() => undefined}
        onOpen={onOpen}
        onReviews={reviews}
        actions={
          <CatalogProductActions
            row={row}
            canWrite
            disabled={false}
            sale={sale}
            show={() => undefined}
            statistics={() => undefined}
          />
        }
      />,
    );
    expect(screen.queryByText(/осталось/) !== null).toBe(stock === 1 || stock === 5);
    fireEvent.click(screen.getByRole("switch"));
    expect(sale).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Отзывы о товаре/ }));
    expect(reviews).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();
    expect(view.container.querySelector("[title]")?.getAttribute("title")).toMatch(/4 фасовки · от 45/);
    view.unmount();
  }
  for (const status of ["hidden", "unavailable"] as const) {
    const row = { ...base, status, stock: 3 };
    const view = render(
      <CatalogProductRow
        row={row}
        currency="VND"
        canWrite={false}
        selecting={false}
        selected={false}
        onSelect={() => undefined}
        onOpen={() => undefined}
        onReviews={() => undefined}
        actions={
          <CatalogProductActions
            row={row}
            canWrite={false}
            disabled={false}
            sale={() => undefined}
            show={() => undefined}
            statistics={() => undefined}
          />
        }
      />,
    );
    expect(screen.queryByText(/осталось/)).toBeNull();
    expect(screen.queryByText(/4,8/)).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("button", { name: /Статистика/ }) !== null).toBe(status !== "hidden");
    view.unmount();
  }
});
it("СП-04: selection uses the whole native checkbox row and never opens product/reviews", () => {
  const select = vi.fn(),
    open = vi.fn();
  render(
    <CatalogProductRow
      row={base}
      currency="VND"
      canWrite
      selecting
      selected={false}
      onSelect={select}
      onOpen={open}
      onReviews={open}
      actions={null}
    />,
  );
  fireEvent.click(screen.getByText(base.name));
  expect(select).toHaveBeenCalledOnce();
  expect(open).not.toHaveBeenCalled();
  const input = screen.getByRole("checkbox");
  fireEvent.keyDown(input, { key: "Enter" });
  expect(select).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("button")).toBeNull();
});
