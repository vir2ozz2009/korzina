import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { CashbackProgram } from "../../shared/contracts/cashback";
import { HttpError } from "../../shared/http-error";
import { SellerCashbackEditor } from "./seller-editor";

const mocks = vi.hoisted(() => ({ save: vi.fn(), refetch: vi.fn(), leave: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ useBlocker: () => ({ status: "idle" }) }));
vi.mock("../seller", () => ({ useCatalogNav: () => ({ leave: mocks.leave }) }));
vi.mock("./seller-api", () => ({
  saveSellerProgram: mocks.save,
  useSellerCashback: () => ({ refetch: mocks.refetch }),
}));
vi.mock("../../ui/Sheet", () => ({
  Sheet: ({ open, children, title }: { open: boolean; children: React.ReactNode; title: string }) =>
    open ? <section aria-label={title}>{children}</section> : null,
}));
vi.mock("../../app/shell/SellerTabs", () => ({ SellerTabs: () => null }));
vi.mock("../../ui/Dialog", () => ({ Dialog: () => null }));
vi.mock("./seller-example", () => ({
  SellerCashbackExample: ({ publish, back, label }: { publish: () => void; back: () => void; label: string }) => (
    <>
      <p>Это пример, заказ не создаётся</p>
      <button type="button" onClick={publish}>
        {label}
      </button>
      <button type="button" onClick={back}>
        Вернуться к условиям
      </button>
    </>
  ),
}));
const active: CashbackProgram = {
  revision: 2,
  publishedRevision: 2,
  status: "active",
  draft: null,
  published: { rateBps: 500, limitBps: 2000 },
};
afterEach(() => {
  sessionStorage.clear();
  cleanup();
  vi.resetAllMocks();
});
it("preserves unpublished edits and active conditions, then publishes directly from the example", async () => {
  mocks.save.mockResolvedValue({
    ...active,
    revision: 3,
    publishedRevision: 3,
    published: { rateBps: 625, limitBps: 2000 },
  });
  render(<SellerCashbackEditor store="test2" account="owner" program={active} />);
  fireEvent.change(screen.getByLabelText("Начислять, %"), { target: { value: "6,25" } });
  expect(screen.getByText(/Изменения ещё не опубликованы/)).toBeTruthy();
  expect(screen.getByText(/Опубликовано: 5% начисления/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Проверить на примере" }));
  fireEvent.click(screen.getByRole("button", { name: "Вернуться к условиям" }));
  expect(screen.getByLabelText("Начислять, %")).toHaveProperty("value", "6,25");
  fireEvent.click(screen.getByRole("button", { name: "Проверить на примере" }));
  fireEvent.click(screen.getByRole("button", { name: "Опубликовать новые условия" }));
  await waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "test2",
      { action: "publish", expectedRevision: 2, terms: { rateBps: 625, limitBps: 2000 } },
      expect.any(String),
    ),
  );
  expect(screen.queryByRole("region", { name: "Условия программы" })).toBeNull();
});
it("keeps edited fields on conflict, requires a fresh check, and rejects excess precision", async () => {
  mocks.save.mockRejectedValue(new HttpError(409, "Условия изменились. Проверьте расчёт", "VERSION_CONFLICT", active));
  mocks.refetch.mockResolvedValue({ data: { ...active, revision: 4 }, isError: false });
  render(<SellerCashbackEditor store="test2" account="owner" program={active} />);
  fireEvent.change(screen.getByLabelText("Начислять, %"), { target: { value: "5,001" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить черновик" }));
  expect(screen.getByText("Укажите процент больше 0 и не больше 100")).toBeTruthy();
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Начислять, %"), { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить черновик" }));
  await screen.findByRole("button", { name: "Проверить актуальные условия" });
  expect(screen.getByLabelText("Начислять, %")).toHaveProperty("value", "7");
  expect(screen.getByRole("button", { name: "Сохранить черновик" })).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByRole("button", { name: "Проверить актуальные условия" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Сохранить черновик" })).toHaveProperty("disabled", false),
  );
  expect(screen.getByLabelText("Начислять, %")).toHaveProperty("value", "7");
});

it("recovers an unknown result after reload using the same operation key and original revision", async () => {
  mocks.save
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce({ ...active, revision: 3, draft: { rateBps: 700, limitBps: 2000 } });
  const first = render(<SellerCashbackEditor store="test2" account="owner" program={active} />);
  fireEvent.change(screen.getByLabelText("Начислять, %"), { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить черновик" }));
  await screen.findByRole("button", { name: "Проверить результат" });
  const original = mocks.save.mock.calls[0];
  first.unmount();
  render(<SellerCashbackEditor store="test2" account="owner" program={{ ...active, revision: 3 }} />);
  expect(screen.getByLabelText("Начислять, %")).toHaveProperty("value", "7");
  fireEvent.click(screen.getByRole("button", { name: "Проверить результат" }));
  await waitFor(() => expect(mocks.save).toHaveBeenNthCalledWith(2, ...original));
  await waitFor(() => expect(sessionStorage.length).toBe(0));
});
