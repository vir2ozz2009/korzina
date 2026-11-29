import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CustomerAgeFilter } from "./CustomerAgeFilter";

afterEach(cleanup);
it("rejects an invalid custom interval and applies a valid one", () => {
  const apply = vi.fn();
  render(<CustomerAgeFilter value="30" apply={apply} />);
  fireEvent.click(screen.getByRole("button", { name: "Другой срок" }));
  fireEvent.change(screen.getByLabelText("Количество дней"), { target: { value: "0" } });
  fireEvent.click(screen.getByRole("button", { name: "Показать" }));
  expect(screen.getByText("Укажите целое число дней больше нуля")).toBeTruthy();
  expect(apply).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Количество дней"), { target: { value: "45" } });
  fireEvent.click(screen.getByRole("button", { name: "Показать" }));
  expect(apply).toHaveBeenCalledWith("45");
});
