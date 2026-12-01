import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { CashbackQuote } from "../../../shared/contracts/cashback";
import { CashbackAmountSheet } from "./CashbackAmountSheet";

vi.mock("../../../ui/Sheet", () => ({ Sheet: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
afterEach(cleanup);
const quote: CashbackQuote = {
  status: "active",
  programRevision: 1,
  accountRevision: 1,
  rateBps: 500,
  limitBps: 2000,
  availableMinor: 19950,
  reservedMinor: 0,
  eligibleMinor: 100000,
  maximumMinor: 19950,
  spendMinor: 10000,
  earnMinor: 0,
  requestedMinor: 10000,
  withoutDiscounts: false,
  needsConfirmation: false,
  units: [],
};

it("rejects excessive precision without rounding and saves the exact fractional maximum", () => {
  const save = vi.fn();
  render(<CashbackAmountSheet open quote={quote} currency="RUB" onClose={vi.fn()} onSave={save} />);
  const input = screen.getByRole("textbox", { name: "Сумма списания" });
  const form = input.closest("form");
  if (!form) throw new Error("Missing cashback amount form");
  fireEvent.change(input, { target: { value: "199,501" } });
  fireEvent.submit(form);
  expect(save).not.toHaveBeenCalled();
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(input);
  fireEvent.click(screen.getByRole("button", { name: "Максимум" }));
  fireEvent.submit(form);
  expect(save).toHaveBeenCalledWith(19950);
});

it("retains input through server errors and checks the previous command before a new save", () => {
  const save = vi.fn();
  const check = vi.fn();
  const view = render(<CashbackAmountSheet open quote={quote} currency="RUB" onClose={vi.fn()} onSave={save} />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "125,50" } });
  view.rerender(
    <CashbackAmountSheet
      open
      quote={quote}
      currency="RUB"
      onClose={vi.fn()}
      onSave={save}
      onCheck={check}
      error="Не удалось подтвердить результат"
    />,
  );
  expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("125,50");
  expect(screen.queryByRole("button", { name: "Сохранить сумму" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Проверить результат" }));
  expect(check).toHaveBeenCalledOnce();
  expect(save).not.toHaveBeenCalled();
});
