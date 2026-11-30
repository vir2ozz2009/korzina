import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PersonalExample } from "./PersonalExample";

const request = vi.fn(async (_url: unknown, init?: RequestInit): Promise<{ json: () => Promise<unknown> }> => {
  if (init?.method !== "POST")
    return { json: async () => ({ lines: [{ variantId: "v1", quantity: 1, priceMinor: 100000 }] }) };
  const { lines } = JSON.parse(String(init.body));
  const quantity = lines[0].quantity;
  return {
    json: async () => ({
      before: { totalMinor: 100000 * quantity },
      after: {
        totalMinor: 90000 * quantity,
        adjustments: [],
        lines: [
          {
            variantId: "v1",
            productId: "p1",
            name: "Молоко",
            unit: "1 л",
            quantity,
            priceMinor: 100000,
            available: true,
            stock: 10,
            image: { src: "https://images.example.test/milk.jpg" },
          },
        ],
      },
      excluded: [],
      exampleProblem: null,
    }),
  };
});
vi.mock("../../http", () => ({ sellerHttp: (...args: [unknown, RequestInit?]) => request(...args) }));
afterEach(() => {
  cleanup();
  request.mockClear();
});

it("opens with a calculated previous order and recalculates when quantity changes", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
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
  expect(await screen.findByRole("img", { name: "Молоко" })).toBeTruthy();
  expect(screen.getByText("Итого с предложением").parentElement?.textContent).toMatch(/90\s*000/);
  fireEvent.click(screen.getByRole("button", { name: "Увеличить количество" }));
  await waitFor(() => expect(screen.getByText("Итого с предложением").parentElement?.textContent).toMatch(/180\s*000/));
});

it("keeps the newer calculation if the previous product selection finishes late", async () => {
  let finishFirst: (() => void) | undefined;
  const result = (total: number) => ({
    before: { totalMinor: total },
    after: { totalMinor: total, adjustments: [], lines: [] },
    excluded: [],
    exampleProblem: null,
  });
  request.mockImplementation(async (_url, init) => {
    if (init?.method !== "POST")
      return { json: async () => ({ lines: [{ variantId: "v1", quantity: 1, priceMinor: 100000 }] }) };
    const { lines } = JSON.parse(String(init.body));
    if (lines.length === 1)
      return await new Promise((resolve) => {
        finishFirst = () => resolve({ json: async () => result(100000) });
      });
    return { json: async () => result(200000) };
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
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
        catalog={{
          currency: "VND",
          variants: [
            { id: "v1", name: "1 л", productName: "Молоко" },
            { id: "v2", name: "1 шт.", productName: "Яблоко" },
          ],
        }}
        back={() => {}}
      />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(finishFirst).toBeTypeOf("function"));
  fireEvent.click(screen.getByRole("button", { name: "Изменить товары" }));
  fireEvent.click(await screen.findByRole("checkbox", { name: "Яблоко · 1 шт." }));
  fireEvent.click(screen.getByRole("button", { name: "Готово" }));
  await waitFor(() => expect(screen.getByText("Итого с предложением").parentElement?.textContent).toMatch(/200\s*000/));
  await act(async () => {
    finishFirst?.();
  });
  expect(screen.getByText("Итого с предложением").parentElement?.textContent).toMatch(/200\s*000/);
});

it("does not erase a code being typed while the automatic calculation finishes", async () => {
  let finish: (() => void) | undefined;
  request.mockImplementation(async (_url, init) => {
    if (init?.method !== "POST")
      return { json: async () => ({ lines: [{ variantId: "v1", quantity: 1, priceMinor: 100000 }] }) };
    expect(JSON.parse(String(init.body)).enteredCode).toBeNull();
    return await new Promise((resolve) => {
      finish = () =>
        resolve({
          json: async () => ({
            before: { totalMinor: 100000 },
            after: { totalMinor: 90000, adjustments: [], lines: [] },
            excluded: [],
            exampleProblem: null,
          }),
        });
    });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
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
  await waitFor(() => expect(finish).toBeTypeOf("function"));
  fireEvent.change(screen.getByLabelText("Промокод"), { target: { value: "EXAMPLE" } });
  await act(async () => {
    finish?.();
  });
  await screen.findByText("Итого с предложением");
  expect((screen.getByLabelText("Промокод") as HTMLInputElement).value).toBe("EXAMPLE");
});
