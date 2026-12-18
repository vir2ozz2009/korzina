import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { orderBadgeLabel } from "../../../app/shell/SellerTabs";
import { sellerRoutes } from "../../../routes/cabinet-routes";
import type { SellerProduct } from "../../../shared/contracts/seller-catalog";
import { storefront } from "../../../testing/storefront";

vi.mock("../../../ui/Sheet", () => ({
  Sheet: ({ open, title, children }: { open: boolean; title: string; children: ReactNode }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ) : null,
}));
const product: SellerProduct = {
  id: "cake",
  name: "Томаты розовые",
  description: "Спелые и сладкие томаты",
  ingredients: "Томаты",
  storageNotes: "Хранить в прохладном месте",
  status: "selling",
  salePause: null,
  revision: 1,
  categoryId: null,
  brandId: null,
  recommendations: "auto",
  recommendationIds: [],
  photos: [],
  variants: [
    {
      id: "sku",
      name: "500 г",
      priceMinor: 250,
      oldPriceMinor: null,
      stock: 12,
      stockRevision: 1,
      purchased: 0,
      visible: true,
      salePause: null,
    },
  ],
};
function cabinet(permissions = ["products", "payments", "orders", "shop_settings", "publish"], teamRole?: string) {
  const shop = {
    id: "test2",
    slug: "test2",
    name: "Учебный",
    role: teamRole ? "member" : "owner",
    teamRole,
    permissions,
    promotions: true,
    storefrontUrl: "http://localhost",
    timeZone: "Europe/Moscow",
  };
  return { telegramId: "test", current: shop, shops: [shop] };
}
it("А-02/03: Ещё сохраняет порядок 6/4/2 и скрывает пустые группы по правам", async () => {
  const router = await storefront(
    "/seller/more?store=test2",
    async (url) => {
      if (url.pathname === "/api/seller/cabinet") return Response.json(cabinet());
      if (url.pathname.endsWith("badge")) return Response.json({ count: 9 });
      return Response.json({ groups: [] });
    },
    sellerRoutes,
  );
  const more = await waitFor(() => {
    const el = document.querySelector(".smm-more");
    expect(el).toBeTruthy();
    return el as HTMLElement;
  });
  expect(
    within(more)
      .getAllByRole("button")
      .map((el) => el.textContent),
  ).toEqual([
    "Настроить витрину",
    "Таблицы",
    "О магазине",
    "Часы работы",
    "Доставка и самовывоз",
    "Оплата",
    "Сотрудники",
    "История действий",
    "Бот магазина",
    "Уведомления",
    "Профиль продавца",
    "Выйти",
  ]);
  fireEvent.click(within(more).getByRole("button", { name: "Настроить витрину" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/seller/showcase"));
});
it("А-26/28: Select пишет только черновик; ошибка не меняет сохранённый статус и название шапки связано с вводом", async () => {
  let writes = 0;
  let refreshFails = true;
  await storefront(
    "/seller/products/cake?store=test2",
    async (url, init) => {
      if (url.pathname === "/api/seller/cabinet") return Response.json(cabinet());
      if (url.pathname.endsWith("/access")) return Response.json({ currency: "RUB", canWrite: true });
      if (url.pathname.endsWith("/products/cake")) {
        if (init?.method === "POST") {
          writes++;
          return Response.json({ error: { code: "VERSION_CONFLICT", message: "Conflict" } }, { status: 409 });
        }
        if (writes && refreshFails)
          return Response.json({ error: { code: "INTERNAL", message: "Temporary" } }, { status: 503 });
        return Response.json(product);
      }
      return Response.json({ groups: [] });
    },
    sellerRoutes,
  );
  const name = await screen.findByRole("textbox", { name: "Название" });
  fireEvent.change(name, { target: { value: "Мой черновик" } });
  await screen.findByRole("heading", { name: "Мой черновик" });
  fireEvent.click(screen.getByRole("button", { name: /Статус товара В продаже/ }));
  const hidden = await screen.findByRole("radio", { name: "Скрыт" });
  fireEvent.click(hidden);
  await waitFor(() => expect(screen.getByRole("button", { name: /Статус товара Скрыт/ })).toBeTruthy());
  expect(document.querySelector(".smm-editor-header-status")?.textContent).toBe("В продаже");
  expect(writes).toBe(0);
  expect(screen.getByRole("button", { name: /Копировать товар/ }).hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  await screen.findByRole("heading", { name: "Данные изменились" });
  expect(writes).toBe(1);
  expect((name as HTMLInputElement).value).toBe("Мой черновик");
  expect(document.querySelector(".smm-editor-header-status")?.textContent).toBe("В продаже");
  fireEvent.click(screen.getByRole("button", { name: "Обновить" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Обновить" }).hasAttribute("disabled")).toBe(false));
  expect(screen.getByRole("heading", { name: "Данные изменились" })).toBeTruthy();
  expect((name as HTMLInputElement).value).toBe("Мой черновик");
  refreshFails = false;
  fireEvent.click(screen.getByRole("button", { name: "Обновить" }));
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Данные изменились" })).toBeNull());
  expect((name as HTMLInputElement).value).toBe("Мой черновик");
});
it("А-38/40: счётчик получает одно каноническое имя с полным числом и склонением", () => {
  for (const [count, label] of [
    [undefined, "Заказы"],
    [0, "Заказы"],
    [1, "Заказы, требует действия: 1 заказ"],
    [2, "Заказы, требуют действия: 2 заказа"],
    [5, "Заказы, требуют действия: 5 заказов"],
    [11, "Заказы, требуют действия: 11 заказов"],
    [21, "Заказы, требует действия: 21 заказ"],
    [100, "Заказы, требуют действия: 100 заказов"],
    [123456, "Заказы, требуют действия: 123456 заказов"],
  ] as const)
    expect(orderBadgeLabel(count)).toBe(label);
});

it.each([
  ["manager", ["products", "shop_settings"], 11],
  ["assembler", ["orders"], 2],
  ["accountant", ["payments"], 2],
  ["custom", ["products"], 4],
  ["custom", ["payments"], 2],
] as const)("А-03: %s %j — только разрешённые входы", async (role, permissions, count) => {
  await storefront(
    "/seller/more?store=test2",
    async (url) => {
      if (url.pathname === "/api/seller/cabinet") return Response.json(cabinet([...permissions], role));
      return Response.json({ count: 0 });
    },
    sellerRoutes,
  );
  const more = await waitFor(() => {
    const el = document.querySelector(".smm-more");
    expect(el).toBeTruthy();
    return el as HTMLElement;
  });
  expect(within(more).getAllByRole("button")).toHaveLength(count);
  expect(within(more).queryByRole("button", { name: "Сотрудники" })).toBeNull();
  if (count === 2)
    expect(
      within(more)
        .getAllByRole("heading")
        .map((el) => el.textContent),
    ).toEqual(["Аккаунт"]);
});

it("А-18/19: операции продолжают день за курсором; очистка сохраняет способ, даты и фокус", async () => {
  const at = Date.parse("2026-11-18T10:05:00Z");
  const seen: URL[] = [];
  await storefront(
    "/seller/money/operations?store=test2&moneyMethod=transfer&from=2026-11-17&to=2026-11-18",
    async (url) => {
      if (url.pathname === "/api/seller/cabinet") return Response.json(cabinet());
      if (url.pathname === "/api/seller/money/operations") {
        seen.push(url);
        const second = url.searchParams.has("cursor");
        return Response.json({
          currency: "RUB",
          revision: 1,
          rows: url.searchParams.get("search")
            ? []
            : Array.from({ length: second ? 2 : 10 }, (_, i) => ({
                id: (second ? 10 : 0) + i,
                number: 108 - i,
                kind: i === 1 ? "returned" : "received",
                amountMinor: 25000,
                at: second && i === 1 ? Date.parse("2025-12-31T10:00:00Z") : at - i * 1000,
                method: "transfer",
              })),
          cursor: second || url.searchParams.get("search") ? undefined : "next",
        });
      }
      return Response.json({ count: 0 });
    },
    sellerRoutes,
  );
  await screen.findByRole("heading", { name: "18 ноября" });
  fireEvent.click(screen.getByRole("button", { name: "Показать ещё" }));
  await screen.findByRole("heading", { name: "31 декабря 2025" });
  expect(screen.getAllByRole("heading", { name: "18 ноября" })).toHaveLength(1);
  const field = screen.getByRole("searchbox");
  fireEvent.change(field, { target: { value: "999999" } });
  await screen.findByRole("heading", { name: "Ничего не найдено" });
  fireEvent.click(screen.getByRole("button", { name: "Очистить поиск" }));
  await waitFor(() => expect(document.activeElement).toBe(field));
  expect(
    seen.every(
      (url) =>
        url.searchParams.get("method") === "transfer" &&
        url.searchParams.get("from") === "2026-11-17" &&
        url.searchParams.get("to") === "2026-11-18",
    ),
  ).toBe(true);
});
