import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PersonalExample } from "./PersonalExample";

const request = vi.fn(
  async (_url: unknown, init?: RequestInit): Promise<{ json: () => Promise<unknown> }> => ({
    json: async () =>
      init?.method === "POST"
        ? {
            before: { totalMinor: 0 },
            after: { totalMinor: 0, adjustments: [], lines: [] },
            draftProblem: { reason: "regular_price" },
            excluded: [{ variantId: "v1" }],
            exampleProblem: "Товар недоступен",
          }
        : { lines: [] },
  }),
);
vi.mock("../../http", () => ({ sellerHttp: (...args: [unknown, RequestInit?]) => request(...args) }));
afterEach(() => {
  cleanup();
  request.mockClear();
});
it("reports unavailable products in the automatically calculated example", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PersonalExample
        store="test2"
        draft={{
          recipientId: "ref",
          goal: "next",
          kind: "automatic",
          discount: { type: "percent", value: 1000 },
          scope: { type: "all" },
          minimumMinor: 0,
          throughDate: null,
        }}
        catalog={{ currency: "VND", variants: [{ id: "v1", name: "1 л", productName: "Молоко" }] }}
        back={() => {}}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Изменить товары" }));
  fireEvent.click(await screen.findByRole("checkbox", { name: "Молоко · 1 л" }));
  fireEvent.click(screen.getByRole("button", { name: "Готово" }));
  expect(await screen.findByText("Товар недоступен")).toBeTruthy();
  expect(screen.getByText("Исключено недоступных товаров: 1")).toBeTruthy();
  expect(screen.getByText("Скидка 10%").parentElement?.textContent).toMatch(/0/);
  expect(screen.getByText("Скидка действует на товары без скидки")).toBeTruthy();
});
