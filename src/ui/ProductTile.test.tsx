import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProductTile, type ProductTileProps } from "./ProductTile";

function Tile({ changes }: { changes: (value: number) => void }) {
  const [value, setValue] = useState(0);
  return (
    <ProductTile
      {...props}
      cart={{
        value,
        max: 1,
        onChange: (n) => {
          changes(n);
          setValue(n);
        },
      }}
    />
  );
}

const props: ProductTileProps = {
  image: null,
  name: "Томаты",
  unit: "500 г",
  currency: "RUB",
  amountMinor: 10000,
  href: "/p/tomato",
  rating: "4,9",
  cart: { value: 1, max: 3, onChange: vi.fn() },
};
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const circle = () => screen.getByRole("button", { name: /В корзине 1/ });
const increase = () => screen.getByRole("button", { name: /^Увеличить:/ });

it("Т-02/10: раскрытие не пишет; таймер отсчитывается заново, рейтинг возвращается", () => {
  render(<ProductTile {...props} />);
  fireEvent.click(circle());
  expect(props.cart.onChange).not.toHaveBeenCalled();
  advance(1900);
  fireEvent.pointerDown(increase());
  advance(1900);
  expect(increase()).toBeTruthy();
  advance(100);
  expect(circle()).toBeTruthy();
});

it("Т-10: pending, ошибка и клавиатурный фокус удерживают степпер; снятие даёт полные 2 с", () => {
  const view = render(<ProductTile {...props} />);
  fireEvent.click(circle());
  view.rerender(<ProductTile {...props} cart={{ ...props.cart, loading: true }} />);
  advance(4000);
  expect((increase() as HTMLButtonElement).disabled).toBe(true);
  view.rerender(<ProductTile {...props} error />);
  advance(4000);
  expect(increase()).toBeTruthy();
  view.rerender(<ProductTile {...props} />);
  advance(1999);
  expect(increase()).toBeTruthy();
  const button = increase();
  const matches = vi.spyOn(button, "matches").mockReturnValue(true);
  act(() => button.focus());
  expect(button.matches).toHaveBeenCalledWith(":focus-visible");
  matches.mockRestore();
  advance(4000);
  expect(increase()).toBeTruthy();
  fireEvent.focusOut(button, { relatedTarget: null });
  advance(1999);
  expect(increase()).toBeTruthy();
  advance(1);
  expect(circle()).toBeTruthy();
});

it("Т-02/05/13: плюс/минус меняют только прежний источник, соблюдают min/max и ноль", () => {
  const changes = vi.fn();
  render(<Tile changes={changes} />);
  fireEvent.click(screen.getByRole("button", { name: /^Добавить:/ }));
  expect(changes).toHaveBeenLastCalledWith(1);
  expect((increase() as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: /^Уменьшить:/ }));
  expect(changes.mock.calls).toEqual([[1], [0]]);
  expect(screen.getByRole("button", { name: /^Добавить:/ })).toBeTruthy();
  cleanup();
  render(<ProductTile {...props} context="В заказе" cart={{ ...props.cart, min: 1 }} />);
  fireEvent.click(screen.getByRole("button", { name: /В заказе 1/ }));
  expect((screen.getByRole("button", { name: /^Уменьшить:/ }) as HTMLButtonElement).disabled).toBe(true);
});

it("Т-04/05/06/12/15/17: фасовки не пишут, недоступное и неизвестное не покупается, смена SKU сбрасывает таймер", () => {
  const choose = vi.fn(),
    open = vi.fn();
  const view = render(
    <ProductTile
      {...props}
      onOpen={open}
      unit="500 г"
      stock={3}
      variants={{ label: "2 фасовки", open: choose }}
      quantityKey="one"
      cart={{ ...props.cart, value: 0, onChooseVariant: choose }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Выбрать фасовку: Томаты" }));
  fireEvent.click(screen.getByRole("button", { name: "500 г · 2 фасовки ›" }));
  expect(choose).toHaveBeenCalledTimes(2);
  expect(open).not.toHaveBeenCalled();
  expect(screen.queryByText("Осталось 3")).toBeNull();
  view.rerender(<ProductTile {...props} quantityKey="one" />);
  fireEvent.click(circle());
  view.rerender(<ProductTile {...props} quantityKey="two" />);
  expect(circle()).toBeTruthy();
  view.rerender(<ProductTile {...props} unknown />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByRole("status", { name: "Количество ещё загружается" })).toBeTruthy();
  view.rerender(<ProductTile {...props} cart={{ ...props.cart, max: 0 }} />);
  expect(screen.getByText("Нет в наличии")).toBeTruthy();
  fireEvent.click(circle());
  expect((screen.getByRole("button", { name: /^Уменьшить:/ }) as HTMLButtonElement).disabled).toBe(false);
  view.rerender(<ProductTile {...props} readOnly />);
  expect(screen.queryByRole("button")).toBeNull();
});

it("П-04: лимит строк не превращает доступный товар в отсутствие", () => {
  render(
    <ProductTile
      {...props}
      available
      quantityReason="Не больше 50 товаров"
      cart={{ ...props.cart, value: 0, max: 0 }}
    />,
  );
  expect(screen.queryByText("Нет в наличии")).toBeNull();
  expect(screen.getByText("Не больше 50 товаров")).toBeTruthy();
  expect((screen.getByRole("button", { name: /^Добавить:/ }) as HTMLButtonElement).disabled).toBe(true);
});
