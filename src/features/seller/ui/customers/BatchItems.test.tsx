import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { BatchItems } from "./BatchItems";

const navigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("../../http", () => ({
  sellerHttp: async () => ({
    json: async () => ({
      items: [
        {
          recipientId: "r1",
          recipientName: "Анна",
          offerId: "o1",
          state: "issued",
          error: null,
          notification: "Отправлено",
        },
        { recipientId: "r2", recipientName: "Гость", offerId: null, state: "failed", error: "Нужен Telegram" },
      ],
      nextCursor: null,
    }),
  }),
}));
afterEach(() => {
  cleanup();
  navigate.mockReset();
});
it("shows named outcomes in Russian and opens an issued offer", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BatchItems store="test2" id="batch" />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("link", { name: /Анна.*Предложение выдано/u }));
  expect(screen.getByText("Отправлено")).toBeTruthy();
  expect(navigate).toHaveBeenCalledWith(
    expect.objectContaining({ to: "/seller/personal-offers/$id", params: { id: "o1" } }),
  );
  expect(screen.getByText(/Гость.*Не выдано.*Нужен Telegram/u)).toBeTruthy();
});
