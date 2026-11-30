import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CustomerRow } from "./CustomerRow";

afterEach(cleanup);
it("opens the customer from the row and keeps Telegram a separate action", () => {
  const open = vi.fn();
  render(
    <CustomerRow
      item={{
        id: "abc123",
        displayName: "Анна",
        phone: null,
        confirmed: true,
        lastOrderAt: "2026-11-29T12:00:00Z",
        telegramUsername: "anna",
        inProgress: 1,
      }}
      timeZone="UTC"
      selecting={false}
      checked={false}
      all={false}
      open={open}
      select={() => {}}
    />,
  );
  expect(screen.getByText(/Последний заказ:/)).toBeTruthy();
  fireEvent.click(screen.getByText("Телефон не указан", { exact: false }));
  expect(open).toHaveBeenCalledOnce();
  expect(screen.getByRole("link", { name: /@anna/ }).getAttribute("href")).toBe("https://t.me/anna");
});
it("toggles selection when clicking the customer details", () => {
  const select = vi.fn();
  render(
    <CustomerRow
      item={{
        id: "abc123",
        displayName: "Анна",
        phone: null,
        confirmed: true,
        lastOrderAt: "2026-11-29T12:00:00Z",
        telegramUsername: null,
        inProgress: 1,
      }}
      timeZone="UTC"
      selecting
      checked={false}
      all={false}
      open={() => {}}
      select={select}
    />,
  );
  fireEvent.click(screen.getByText("Анна"));
  expect(select).toHaveBeenCalledWith(true);
});
