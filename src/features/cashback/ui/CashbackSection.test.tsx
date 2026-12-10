import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { CashbackQuote } from "../../../shared/contracts/cashback";
import { BuyerCashbackSummary } from "./BuyerCashbackSummary";
import { CashbackSection } from "./CashbackSection";

afterEach(cleanup);
const quote: CashbackQuote = {
  status: "active",
  programRevision: 1,
  accountRevision: 1,
  rateBps: 500,
  limitBps: 2000,
  availableMinor: 35000,
  reservedMinor: 0,
  eligibleMinor: 100000,
  maximumMinor: 20000,
  spendMinor: 0,
  earnMinor: 7500,
  requestedMinor: null,
  withoutDiscounts: false,
  needsConfirmation: false,
  units: [],
};

it("keeps the switch about spending and hides earning when spending is selected", () => {
  const toggle = vi.fn();
  const edit = vi.fn();
  const view = render(<CashbackSection quote={quote} currency="RUB" onToggle={toggle} onEdit={edit} />);
  const control = screen.getByRole("switch", { name: /Списать 200/ });
  expect(control.getAttribute("aria-checked")).toBe("false");
  expect(screen.queryByText(/Начислим 75/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Изменить сумму" })).toBeNull();
  fireEvent.click(control);
  expect(toggle).toHaveBeenCalledWith(true);
  view.rerender(
    <CashbackSection
      quote={{ ...quote, spendMinor: 15000, earnMinor: 0, requestedMinor: 15000 }}
      currency="RUB"
      onToggle={toggle}
      onEdit={edit}
    />,
  );
  expect(screen.getByRole("switch", { name: /Списать 150/ }).getAttribute("aria-checked")).toBe("true");
  expect(screen.queryByText(/Начислим/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Изменить сумму" }));
  expect(edit).toHaveBeenCalledOnce();
});

it("shows a single muted accrual and no spending control on a zero balance", () => {
  render(
    <>
      <CashbackSection
        quote={{ ...quote, availableMinor: 0, maximumMinor: 0, eligibleMinor: 0 }}
        currency="RUB"
        onToggle={vi.fn()}
        onEdit={vi.fn()}
      />
      <BuyerCashbackSummary cashback={quote} currency="RUB" />
    </>,
  );
  expect(screen.getAllByText(/Кэшбэк за заказ \+75/)).toHaveLength(1);
  expect(screen.queryByText(/Начислим после получения/)).toBeNull();
  expect(screen.queryByRole("heading", { name: "Кэшбэк" })).toBeNull();
  expect(screen.queryByText(/Пока нет кэшбэка|Начислим 75/)).toBeNull();
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.queryByText(/Списать 0|На балансе|Лимит программы|только на товары без/)).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

it("explains the program limit only when it reduces the available spending amount", () => {
  const view = render(<CashbackSection quote={quote} currency="RUB" onToggle={vi.fn()} onEdit={vi.fn()} />);
  expect(screen.getByText(/Лимит программы: 20%/)).toBeTruthy();
  for (const limited of [
    { availableMinor: 10000, maximumMinor: 10000 },
    { availableMinor: 20000, maximumMinor: 20000 },
    { eligibleMinor: 0, maximumMinor: 0 },
    { limitBps: 10000, maximumMinor: 100000, availableMinor: 150000 },
  ]) {
    view.rerender(
      <CashbackSection quote={{ ...quote, ...limited }} currency="RUB" onToggle={vi.fn()} onEdit={vi.fn()} />,
    );
    expect(screen.queryByText(/Лимит программы/)).toBeNull();
  }
});

it("offers comparison without enabling unavailable spending and requires explicit changed quote acceptance", () => {
  const compare = vi.fn();
  const confirm = vi.fn();
  render(
    <CashbackSection
      quote={{ ...quote, maximumMinor: 0, eligibleMinor: 0, needsConfirmation: true }}
      currency="RUB"
      onToggle={vi.fn()}
      onEdit={vi.fn()}
      onCompare={compare}
      onConfirm={confirm}
    />,
  );
  expect((screen.getByRole("switch") as HTMLInputElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Посмотреть вариант с кэшбэком" }));
  expect(compare).toHaveBeenCalledOnce();
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Принять расчёт" }));
  expect(confirm).toHaveBeenCalledOnce();
});

it("preserves the paused balance wording instead of pretending it is zero", () => {
  render(<CashbackSection quote={{ ...quote, status: "paused" }} currency="RUB" onToggle={vi.fn()} onEdit={vi.fn()} />);
  expect(screen.getByText("Программа на паузе. Ваш кэшбэк сохранён")).toBeTruthy();
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.queryByText(/Начислим/)).toBeNull();
});

it("lets the buyer accept a paused program's changed quote without being trapped at checkout", () => {
  const confirm = vi.fn();
  render(
    <CashbackSection
      quote={{ ...quote, status: "paused", earnMinor: 0, needsConfirmation: true }}
      currency="RUB"
      onToggle={vi.fn()}
      onEdit={vi.fn()}
      onConfirm={confirm}
    />,
  );
  expect(screen.queryByRole("switch")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Принять расчёт без кэшбэка" }));
  expect(confirm).toHaveBeenCalledOnce();
});

it("ЛТ-12 предлагает явное сравнение смешанной корзины при фактической любимой скидке", () => {
  const compare = vi.fn();
  const view = render(
    <CashbackSection
      quote={quote}
      currency="RUB"
      onToggle={vi.fn()}
      onEdit={vi.fn()}
      onCompare={compare}
      favoriteApplied
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Посмотреть вариант с кэшбэком" }));
  expect(compare).toHaveBeenCalledOnce();
  view.rerender(
    <CashbackSection quote={quote} currency="RUB" onToggle={vi.fn()} onEdit={vi.fn()} onCompare={compare} />,
  );
  expect(screen.queryByRole("button", { name: "Посмотреть вариант с кэшбэком" })).toBeNull();
});
