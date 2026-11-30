import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CustomerContact } from "./CustomerContact";

vi.mock("../../../../app/shell/ToastProvider", () => ({ useToast: () => vi.fn() }));
afterEach(cleanup);
it("keeps the phone copy action on the phone row without a redundant Telegram status", () => {
  render(
    <CustomerContact
      person={{
        id: "ref",
        displayName: "Анна",
        phone: "+79990000000",
        telegramUsername: "anna",
        confirmed: true,
        revision: "1",
        lastOrderAt: "2026-11-29T00:00:00Z",
      }}
    />,
  );
  const phone = screen.getByText("Телефон").parentElement;
  expect(phone?.contains(screen.getByRole("button", { name: "Скопировать телефон" }))).toBe(true);
  expect(screen.queryByText("Telegram подключён")).toBeNull();
});
