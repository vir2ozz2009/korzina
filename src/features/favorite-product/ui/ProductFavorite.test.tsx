import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { HttpError } from "../../../shared/http-error";
import { ProductFavorite } from "./ProductFavorite";

const m = vi.hoisted(() => ({ error: null as unknown }));
vi.mock("../api", () => ({
  usePublicTerms: () => ({ data: { program: { rateBps: 1000, assortment: { mode: "all" } } } }),
  useFavoriteStatus: () => ({ error: m.error, isError: !!m.error, refetch: vi.fn() }),
}));
vi.mock("../../contact", () => ({
  useContact: () => ({ data: { telegramLinked: true }, error: null, isError: false }),
}));
vi.mock("./BuyerEntry", () => ({ useStartChoice: () => vi.fn(), FavoriteTermsSheet: () => null }));
vi.mock("./Conditions", () => ({ dateAt: () => "9 декабря" }));
vi.mock("./Feedback", () => ({ Feedback: () => <p role="alert">Не удалось обновить</p> }));
afterEach(cleanup);

it.each([401, 403])("Т-32: %i скрывает личный знак, даже когда цена ещё содержит старый выбранный товар", (status) => {
  m.error = new HttpError(status, "Нет доступа");
  render(<ProductFavorite id="milk" variant="milk1" selected="Ваш любимый товар" />);
  expect(screen.queryByText("Ваш любимый товар")).toBeNull();
  expect(screen.queryByRole("button", { name: "Условия любимого товара" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Выбрать любимым" })).toBeNull();
});

it("Т-32: сетевой сбой сохраняет подтверждённый знак, но не создаёт предложение выбора", () => {
  m.error = new HttpError(503, "Нет связи");
  render(<ProductFavorite id="milk" variant="milk1" selected="Ваш любимый товар" />);
  expect(screen.getByText("Ваш любимый товар")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Условия любимого товара" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Выбрать любимым" })).toBeNull();
});
