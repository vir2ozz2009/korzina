import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HttpError } from "../../../shared/http-error";
import { QuickHome } from "./QuickHome";

const m = vi.hoisted(() => {
  const query = () => ({ data: undefined as unknown, error: null as unknown, isError: false, refetch: vi.fn() });
  return {
    signals: query(),
    contact: query(),
    orders: query(),
    cash: query(),
    terms: query(),
    regular: query(),
    favorites: { ids: [] as string[], failed: false, retry: vi.fn() },
    navigate: vi.fn(),
    buyer: true,
  };
});
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => m.navigate }));
vi.mock("../../../app/bootstrap", () => ({ bootstrap: { features: { cashback: true, favoriteProduct: true } } }));
vi.mock("../../../app/cabinet-storefront", () => ({ cabinetStorefront: undefined }));
vi.mock("../../../app/telegram/launch", () => ({ telegramLaunch: false }));
vi.mock("../../../shared/shop-session", () => ({ hasBuyerMarker: () => m.buyer }));
vi.mock("../../../shared/shop-api", () => ({ buyerOrderSearch: (p: object) => p }));
vi.mock("../storefront-offers-api", () => ({ useOfferSignals: () => m.signals }));
vi.mock("../../contact", () => ({ useContact: () => m.contact }));
vi.mock("../../orders", () => ({ useActiveOrders: () => m.orders }));
vi.mock("../../cashback", () => ({ useCashbackBalance: () => m.cash }));
vi.mock("../../favorite-product", () => ({ usePublicTerms: () => m.terms }));
vi.mock("../../regular-orders", () => ({ useRegular: () => m.regular }));
vi.mock("../../favorites", () => ({ useFavorites: () => m.favorites }));
beforeEach(() => {
  for (const q of [m.signals, m.contact, m.orders, m.cash, m.terms, m.regular]) {
    q.data = undefined;
    q.error = null;
    q.isError = false;
    q.refetch.mockClear();
  }
  m.buyer = true;
  m.favorites.ids = [];
  m.terms.data = { program: { rateBps: 1000 } };
});
afterEach(cleanup);

it("скрывает одну кнопку, неизвестный баланс и резерв; показывает доступный баланс и подтверждённый regular", () => {
  const view = render(<QuickHome />);
  expect(screen.queryByRole("region")).toBeNull();
  m.contact.data = { telegramLinked: true };
  m.cash.data = {
    pages: [
      {
        program: { status: "active", published: {} },
        account: { availableMinor: 0, reservedMinor: 1200, currency: "VND" },
      },
    ],
  };
  m.regular.data = { program: { active: true }, telegram: true, enabled: false, offer: {}, selection: {} };
  view.rerender(<QuickHome />);
  expect(screen.queryByRole("region")).toBeNull();
  m.cash.data = {
    pages: [{ program: { status: "active", published: {} }, account: { availableMinor: 1200, currency: "VND" } }],
  };
  view.rerender(<QuickHome />);
  expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
    expect.stringMatching(/Кэшбэк.*1\s200.*₫/u),
    "Любимый товар",
  ]);
  m.regular.data = { program: { active: true }, telegram: true, enabled: true };
  view.rerender(<QuickHome />);
  expect(screen.getByRole("button", { name: "Регулярный заказ" })).toBeTruthy();
});

it("ошибка с кешем сохраняет подтверждённые кнопки и повторяет только сбойный источник; 403 скрывает личное", () => {
  m.orders.data = { data: { lastCompletedNumber: 104 } };
  m.orders.error = new Error("offline");
  m.orders.isError = true;
  const view = render(<QuickHome />);
  expect(screen.getByRole("button", { name: "Повторить заказ" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Повторить" }));
  expect(m.orders.refetch).toHaveBeenCalledOnce();
  expect(m.terms.refetch).not.toHaveBeenCalled();
  m.orders.error = new HttpError(403, "Нет доступа");
  view.rerender(<QuickHome />);
  expect(screen.queryByRole("region")).toBeNull();
  m.orders.error = new Error("offline");
  m.orders.data = undefined;
  view.rerender(<QuickHome />);
  expect(screen.getByRole("alert").textContent).toContain("Не удалось обновить");
  expect(screen.queryByRole("button", { name: "Повторить заказ" })).toBeNull();
});

it("гость видит только публичные условия и собственное избранное", () => {
  m.buyer = false;
  m.orders.data = { data: { lastCompletedNumber: 104 } };
  m.favorites.ids = ["milk"];
  render(<QuickHome />);
  expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Любимый товар", "Избранное"]);
});

it("А-27: одна новая кнопка показывает ряд и порядок сохранён", () => {
  m.buyer = false;
  m.terms.data = undefined;
  m.signals.data = { sale: true, bundles: false };
  const view = render(<QuickHome />);
  expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Скидки"]);
  m.favorites.ids = ["milk"];
  m.signals.data = { sale: true, bundles: true };
  view.rerender(<QuickHome />);
  expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Избранное", "Скидки", "Наборы"]);
});
