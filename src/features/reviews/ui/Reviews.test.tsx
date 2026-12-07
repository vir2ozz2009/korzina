import { QueryClient } from "@tanstack/react-query";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sellerReviewKey } from "../api";
import { ProductReviews } from "./ProductReviews";
import { ReviewSettings } from "./ReviewSettings";
import { SellerReview } from "./SellerReview";
import { renderReviews } from "./testing";

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("О-05/16: no comments means summary has no transition or empty list", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        rating: { enabled: true, count: 2, average: 4.5 },
        hasComments: false,
        items: [],
        nextCursor: null,
      }),
    ),
  );
  await renderReviews(
    <>
      <ProductReviews id="p1" />
      <ProductReviews id="p1" comments />
    </>,
  );
  await screen.findByText("4,5 · 2 оценки");
  expect(screen.queryByRole("button", { name: "Открыть оценки и отзывы" })).toBeNull();
  expect(screen.queryByText("Все отзывы ›")).toBeNull();
});
it("О-05/15: captions switch immediately, save failure keeps fields; second toggle retains value when disabled", async () => {
  const settings = { enabled: true, comments: true, version: 0 },
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData([...sellerReviewKey("test2", "a1"), "settings"], settings);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ error: { code: "VALIDATION", message: "Ошибка сохранения" } }, { status: 400 })),
  );
  await renderReviews(<ReviewSettings store="test2" account="a1" settings={settings} />, client);
  const enabled = await screen.findByRole("switch", { name: "Отзывы покупателей" }),
    comments = screen.getByRole("switch", { name: "Показывать комментарии" });
  fireEvent.click(comments);
  expect(screen.getByText("Купившие пишут отзывы — их видите только вы")).toBeTruthy();
  fireEvent.click(enabled);
  expect(screen.getByText("Рейтинга на витрине нет, история сохранится")).toBeTruthy();
  expect((comments as HTMLInputElement).disabled).toBe(true);
  expect((comments as HTMLInputElement).checked).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  await screen.findByText("Ошибка сохранения");
  expect((enabled as HTMLInputElement).checked).toBe(false);
  expect(client.getQueryData([...sellerReviewKey("test2", "a1"), "settings"])).toEqual(settings);
});
it("О-16: public section uses same first two comments and full list starts at beginning", async () => {
  const rows = [1, 2, 3].map((n) => ({
    id: String(n),
    stars: 5,
    pack: "500 г",
    buyerUpdatedAt: Date.UTC(2026, 11, 7),
    comment: `Комментарий ${n}`,
    reply: null,
  }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) =>
      Response.json({
        rating: { enabled: true, count: 3, average: 5 },
        hasComments: true,
        items: String(url).includes("limit=20") ? rows : rows.slice(0, 2),
        nextCursor: null,
      }),
    ),
  );
  await renderReviews(<ProductReviews id="p1" comments />);
  await screen.findByText("Комментарий 1");
  expect(screen.queryByText("Комментарий 3")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Все отзывы ›" }));
  await screen.findByRole("dialog", { name: "Оценки и отзывы" });
  await waitFor(() => expect(screen.getAllByText("Комментарий 1")).toHaveLength(2));
  expect(screen.getByText("Комментарий 3")).toBeTruthy();
});

it("О-08/12: revoked products on save removes protected text and the reply draft immediately", async () => {
  const row = {
    id: "r1",
    productId: "p1",
    name: "Томаты",
    pack: "500 г",
    stars: 5,
    comment: "Приватный комментарий",
    reply: null,
    hidden: true,
    version: 0,
    buyerUpdatedAt: 1,
    publicationStatus: "Комментарий скрыт",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, init) =>
      init.method === "POST"
        ? Response.json({ error: { code: "FORBIDDEN", message: "Нет доступа" } }, { status: 403 })
        : Response.json(row),
    ),
  );
  await renderReviews(
    <SellerReview
      store="revoked"
      account="a1"
      id="r1"
      settings={{ enabled: true, comments: true, version: 0 }}
      close={() => {}}
    />,
  );
  await screen.findByText("Приватный комментарий");
  fireEvent.click(screen.getByRole("button", { name: "Ответить" }));
  const field = screen.getByRole("textbox", { name: "Ответ магазина" });
  fireEvent.change(field, { target: { value: "Неотправленный ответ" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  await screen.findByText("Нет доступа к отзывам");
  expect(screen.queryByText("Приватный комментарий")).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});
