import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PersonalExample } from "./PersonalExample";

const request = vi.fn(
  async (_url: unknown, init?: RequestInit): Promise<{ json: () => Promise<unknown> }> => ({
    json: async () =>
      init?.method === "POST"
        ? {
            before: { totalMinor: 100000 },
            after: {
              totalMinor: 90000,
              adjustments: [],
              lines: [
                {
                  variantId: "v1",
                  productId: "p1",
                  name: "Молоко",
                  unit: "1 л",
                  quantity: 1,
                  priceMinor: 100000,
                  available: true,
                },
              ],
            },
            excluded: [],
            exampleProblem: null,
          }
        : { lines: [] },
  }),
);
vi.mock("../../http", () => ({ sellerHttp: (...args: [unknown, RequestInit?]) => request(...args) }));
afterEach(() => {
  cleanup();
  request.mockClear();
});
it("opens the product picker as a separate sheet and returns with the selection", async () => {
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
  const picker = await screen.findByRole("dialog", { name: "Товары для примера" });
  expect(picker).toBeTruthy();
  fireEvent.click(screen.getByRole("checkbox", { name: "Молоко · 1 л" }));
  fireEvent.click(screen.getByRole("button", { name: "Готово" }));
  await screen.findByText("Молоко");
  fireEvent.click(screen.getByRole("button", { name: "Изменить товары" }));
  expect((await screen.findByRole<HTMLInputElement>("checkbox", { name: "Молоко · 1 л" })).checked).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Назад" }));
  await screen.findByText("Молоко");
});

it("shows an image returned for a product in the quoted basket", async () => {
  request.mockImplementation(async (_url, init) => ({
    json: async () =>
      init?.method === "POST"
        ? {
            before: { totalMinor: 100000 },
            after: {
              totalMinor: 90000,
              adjustments: [],
              lines: [
                {
                  variantId: "v1",
                  productId: "p1",
                  name: "Молоко",
                  unit: "1 л",
                  quantity: 1,
                  priceMinor: 100000,
                  totalMinor: 90000,
                  available: true,
                  image: { src: "https://images.example.test/milk.jpg" },
                },
              ],
            },
            excluded: [],
            exampleProblem: null,
          }
        : { lines: [] },
  }));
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
  fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));
  const image = await screen.findByRole<HTMLImageElement>("img", { name: "Молоко" });
  expect(image.getAttribute("src")).toContain("milk.jpg");
});
