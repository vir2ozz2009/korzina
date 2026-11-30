import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CreateDraftForm } from "./CreateDraftForm";

const mutate = vi.fn();
let available = true;
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../api", () => ({ useCreateDraft: () => ({ mutate, isPending: false, reset: vi.fn() }) }));
vi.mock("./useSlugCheck", () => ({ useSlugCheck: () => ({ available, message: undefined, hint: undefined }) }));

afterEach(() => {
  cleanup();
  mutate.mockClear();
  available = true;
});

it("повторяет создание тем же ключом после потери ответа, даже если адрес уже занят", () => {
  const view = render(<CreateDraftForm />);
  fireEvent.change(screen.getByLabelText("Название"), { target: { value: "Bread" } });
  fireEvent.click(screen.getByText("Страна"));
  fireEvent.click(screen.getByLabelText(/Вьетнам/));
  fireEvent.click(screen.getByRole("button", { name: "Создать" }));
  expect(mutate).toHaveBeenCalledTimes(1);
  available = false;
  view.rerender(<CreateDraftForm />);
  fireEvent.click(screen.getByRole("button", { name: "Создать" }));
  expect(mutate).toHaveBeenCalledTimes(2);
  expect(mutate.mock.calls[1][0]).toEqual(mutate.mock.calls[0][0]);
  fireEvent.change(screen.getByLabelText("Название"), { target: { value: "Another" } });
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Создать" }).disabled).toBe(true);
});
