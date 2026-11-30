import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { GroupPersonalExample } from "./GroupPersonalExample";

const request = vi.fn(async (url: URL) => ({
  json: async () =>
    url.pathname.endsWith("example-recipient") ? { recipient: { id: "a1", displayName: "Анна" } } : { lines: [] },
}));
vi.mock("../../http", () => ({ sellerHttp: (url: URL) => request(url) }));
afterEach(() => {
  cleanup();
  request.mockClear();
});
it("names the server-selected recipient and warns that other results can differ", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <GroupPersonalExample
        store="test2"
        selection={{ type: "ids", ids: ["a1", "b1"] }}
        draft={{
          recipientId: "batch",
          goal: "next",
          kind: "automatic",
          discount: { type: "percent", value: 1000 },
          scope: { type: "all" },
          minimumMinor: 0,
          throughDate: null,
        }}
        catalog={{ currency: "VND", variants: [] }}
        back={() => {}}
      />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Пример для Анна · a1. У других покупателей итог может отличаться.")).toBeTruthy();
  await screen.findByText("Изменить товары");
  await waitFor(() =>
    expect(request.mock.calls.some(([url]) => url.searchParams.get("recipientId") === "a1")).toBe(true),
  );
  expect(request.mock.calls.some(([url]) => url.pathname.endsWith("/example"))).toBe(false);
});
