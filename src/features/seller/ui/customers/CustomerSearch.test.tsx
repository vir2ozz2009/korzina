import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CustomerSearch } from "./CustomerSearch";

afterEach(cleanup);
it("searches from one field as the query changes", () => {
  const change = vi.fn();
  render(<CustomerSearch value="" change={change} />);
  fireEvent.change(screen.getByRole("searchbox", { name: "Имя или телефон" }), {
    target: { value: "Анна" },
  });
  expect(change).toHaveBeenCalledWith("Анна");
  expect(screen.queryByRole("button", { name: "Найти" })).toBeNull();
});
