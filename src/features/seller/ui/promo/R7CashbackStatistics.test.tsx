import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { R7CashbackStatistics } from "./R7CashbackStatistics";

vi.mock("../../api", () => ({ sellerSessionHeaders: () => ({}) }));
vi.mock("../../../../ui/Sheet", () => ({
  Sheet: ({ open, children }: { open: boolean; children: unknown }) => (open ? children : null),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const data = {
  currency: "RUB",
  balanceMinor: 15000,
  creditedMinor: 5700,
  spentMinor: 2000,
  customers: 2,
  start: 0,
  end: 1,
  asOf: 1,
};
it("late results of an old period cannot replace the new period, while balance and customers keep their meaning", async () => {
  let finish: (v: Response) => void = () => {};
  const fetcher = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<Response>((r) => {
          finish = r;
        }),
    )
    .mockResolvedValueOnce(Response.json({ ...data, creditedMinor: 1000 }));
  vi.stubGlobal("fetch", fetcher);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <R7CashbackStatistics store="a" account="owner" zone="Europe/Moscow" />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("button", { name: "30 дней ›" }));
  fireEvent.click(screen.getByRole("button", { name: "7 дней" }));
  await screen.findByText("10 ₽");
  await act(async () => finish(Response.json(data)));
  expect(screen.queryByText("57 ₽")).toBeNull();
  expect(screen.getByText("150 ₽")).toBeTruthy();
  expect(screen.getByText("2")).toBeTruthy();
  expect(new URL(fetcher.mock.calls[1][0], "http://local").searchParams.get("from")).not.toBe(
    new URL(fetcher.mock.calls[0][0], "http://local").searchParams.get("from"),
  );
  client.clear();
});
it("a refusal on a fresh access check hides the protected values and removes their cache", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json(data))
    .mockResolvedValueOnce(Response.json({ error: { code: "FORBIDDEN", message: "Нет доступа" } }, { status: 403 }));
  vi.stubGlobal("fetch", fetcher);
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <R7CashbackStatistics store="a" account="owner" zone="UTC" />
    </QueryClientProvider>,
  );
  await screen.findByText("150 ₽");
  await act(() => client.invalidateQueries({ queryKey: ["r7-cashback-statistics", "a", "owner"] }));
  await screen.findByText("Доступ к результатам ограничен");
  expect(screen.queryByText("150 ₽")).toBeNull();
  expect(
    client
      .getQueriesData({ queryKey: ["r7-cashback-statistics", "a", "owner"] })
      .every(([, value]) => value === undefined),
  ).toBe(true);
  client.clear();
});
