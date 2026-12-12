import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { HttpError } from "../../../shared/http-error";
import { BuyerEditorScreen } from "./BuyerEditorScreen";

const state = vi.hoisted(() => ({ error: undefined as Error | undefined }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn(), useParams: () => ({ number: "24" }) }));
vi.mock("../../../app/shell/Header", () => ({ Header: () => null }));
vi.mock("../../../app/shell/Screen", () => ({ Screen: ({ children }: { children: ReactNode }) => children }));
vi.mock("../../contact", () => ({ ContactSheet: () => null, PhoneExit: () => null, startContactLogin: vi.fn() }));
vi.mock("../../orders", () => ({
  useBuyerOrder: () => ({ data: { number: 24 }, isError: !!state.error, error: state.error }),
}));
vi.mock("./BuyerEditorContent", () => ({ BuyerEditor: () => <p>Закрытые данные заказа</p> }));
afterEach(cleanup);

it.each([401, 403, 404])("ДО-16: HTTP%s скрывает ранее закешированный заказ", (status) => {
  state.error = new HttpError(status, "Доступ закрыт", status === 404 ? "NOT_FOUND" : "FORBIDDEN");
  render(<BuyerEditorScreen />);
  expect(screen.queryByText("Закрытые данные заказа")).toBeNull();
  expect(screen.getByText(status === 404 ? "Заказ недоступен" : "Войдите в магазин")).toBeDefined();
});
it("ДО-19: обычный сетевой сбой сохраняет открытый редактор", () => {
  state.error = new TypeError("Failed to fetch");
  render(<BuyerEditorScreen />);
  expect(screen.getByText("Закрытые данные заказа")).toBeDefined();
});
