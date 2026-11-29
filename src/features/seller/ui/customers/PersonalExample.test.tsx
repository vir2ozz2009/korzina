import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PersonalExample } from "./PersonalExample";

const request = vi.fn(
  async (_url: unknown, init?: RequestInit): Promise<{ json: () => Promise<unknown> }> => ({
    json: async () =>
      init?.method === "POST"
        ? {
            before: { totalMinor: 100000 },
            after: { totalMinor: 90000, adjustments: [], lines: [] },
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
it("applies a demonstration code only after the seller enters it", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PersonalExample
        store="test2"
        draft={{
          recipientId: "ref",
          goal: "next",
          kind: "code",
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
  await screen.findByText("Демонстрационный код: EXAMPLE · не действует в заказе");
  fireEvent.click(screen.getByRole("button", { name: "Изменить товары" }));
  fireEvent.click(await screen.findByRole("checkbox", { name: "Молоко · 1 л" }));
  fireEvent.click(screen.getByRole("button", { name: "Готово" }));
  fireEvent.change(screen.getByLabelText("Промокод"), { target: { value: "EXAMPLE" } });
  fireEvent.click(screen.getByRole("button", { name: "Применить" }));
  await waitFor(() =>
    expect(
      request.mock.calls.some(
        ([, init]) => init?.method === "POST" && JSON.parse(String(init.body)).enteredCode === "EXAMPLE",
      ),
    ).toBe(true),
  );
});

it("keeps the previous example code and total when a replacement is unknown", async () => {
  request.mockImplementation(async (_url, init) => ({
    json: async () =>
      init?.method === "POST"
        ? JSON.parse(String(init.body)).enteredCode === "BAD"
          ? {
              before: { totalMinor: 100000 },
              after: { totalMinor: 100000, adjustments: [], lines: [], promo: { reason: "unknown" } },
              excluded: [],
              exampleProblem: null,
            }
          : {
              before: { totalMinor: 100000 },
              after: { totalMinor: 90000, adjustments: [], lines: [], promo: { reason: "applied" } },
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
          kind: "code",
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
  fireEvent.change(screen.getByLabelText("Промокод"), { target: { value: "EXAMPLE" } });
  fireEvent.click(screen.getByRole("button", { name: "Применить" }));
  await screen.findByText(/90\s*000/);
  fireEvent.change(screen.getByLabelText("Промокод"), { target: { value: "BAD" } });
  fireEvent.click(screen.getByRole("button", { name: "Применить" }));
  await screen.findByText("Код не найден");
  expect(screen.getByText("Итого с предложением").parentElement?.textContent).toMatch(/90\s*000/);
  fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));
  await waitFor(() => expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body)).enteredCode).toBe("EXAMPLE"));
});

it("asks before replacing a valid example code and preserves it on cancel", async () => {
  request.mockImplementation(async (_url, init) => ({
    json: async () =>
      init?.method === "POST"
        ? {
            before: { totalMinor: 100000 },
            after: {
              totalMinor: JSON.parse(String(init.body)).enteredCode === "OTHER" ? 95000 : 90000,
              adjustments: [],
              lines: [],
              promo: { reason: "applied" },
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
          kind: "code",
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
  fireEvent.change(screen.getByLabelText("Промокод"), { target: { value: "EXAMPLE" } });
  fireEvent.click(screen.getByRole("button", { name: "Применить" }));
  await screen.findByText(/90\s*000/);
  fireEvent.change(screen.getByLabelText("Промокод"), { target: { value: "OTHER" } });
  fireEvent.click(screen.getByRole("button", { name: "Применить" }));
  await screen.findByText("Заменить промокод?");
  expect(screen.getByText("Итого с предложением").parentElement?.textContent).toMatch(/90\s*000/);
  fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
  fireEvent.click(screen.getByRole("button", { name: "Рассчитать" }));
  await waitFor(() => expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body)).enteredCode).toBe("EXAMPLE"));
});

it("shows every applied benefit in a basket example", async () => {
  request.mockImplementation(async (_url, init) => ({
    json: async () =>
      init?.method === "POST"
        ? {
            before: { totalMinor: 100000 },
            after: {
              totalMinor: 70000,
              adjustments: [
                { label: "Набор А", amount: -10000 },
                { label: "Набор Б", amount: -20000 },
              ],
              lines: [],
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
  await screen.findByText(/Набор А/);
  expect(screen.getByText(/Набор Б/)).toBeTruthy();
});
