import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import type { RegularState } from "../../../shared/contracts/regular-orders";
import { filledCart, storefront } from "../../../testing/storefront";

it.each([
  { before: null, after: 14, retry: false },
  { before: 7, after: 14, retry: false },
  { before: 7, after: null, retry: false },
  { before: 7, after: 14, retry: true },
] as const)(
  "BUG-001: period sheet stays closed after saving $before → $after across a cart revision (retry=$retry)",
  async ({ before, after, retry }) => {
    let revision = 1;
    let saved = false;
    let refreshed = 0;
    let finishOldRead!: (response: Response) => void;
    const oldRead = new Promise<Response>((resolve) => {
      finishOldRead = resolve;
    });
    const commands: unknown[] = [];
    const keys: (string | null)[] = [];
    const regular: RegularState = {
      program: { active: true, rateBps: 500, version: 1 },
      telegram: true,
      promotions: true,
      enabled: true,
      period: 7,
      version: 1,
      selection: before === null ? null : { period: before, expectedVersion: 1, programVersion: 1 },
      cartRevision: revision,
      offer: { rateBps: 500, throughDate: "2026-12-15" },
    };
    const router = await storefront("/cart", (url, init) => {
      switch (url.pathname) {
        case "/api/cart":
          return Response.json({ ...filledCart, revision });
        case "/api/auth/contact":
          return Response.json({ phone: "+84912345678", telegramLinked: true, region: "VN" });
        case "/api/auth/guest":
          return Response.json({});
        case "/api/regular-orders":
          // The cart's new revision mounts a second query before the invalidated old one finishes.
          if (saved && ++refreshed === 1) return oldRead;
          return Response.json(regular);
        case "/api/regular-orders/cart":
          commands.push(JSON.parse(String(init?.body)));
          keys.push(new Headers(init?.headers).get("Idempotency-Key"));
          if (retry && commands.length === 1)
            return Response.json({ error: { message: "Не удалось сохранить период" } }, { status: 409 });
          saved = true;
          revision++;
          regular.cartRevision = revision;
          regular.selection = after === null ? null : { period: after, expectedVersion: 1, programVersion: 1 };
          return Response.json({});
        case "/api/receiving":
          return Response.json({
            receiving: { mode: "pickup" },
            pickup: { address: "Магазин" },
            acceptingOrders: true,
            revision,
            savedAddresses: [],
            availability: null,
          });
        case "/api/checkout/summary":
          return Response.json({ currency: "VND", acceptingOrders: true, shortMinor: 0, totalMinor: 45000 });
        default:
          return new Response(null, { status: 404 });
      }
    });
    const checkbox = await screen.findByRole<HTMLInputElement>("checkbox", { name: /Напоминания|Повторять|Сделать/i });
    await waitFor(() => expect(checkbox.disabled).toBe(false));
    fireEvent.click(checkbox);
    await screen.findByRole("dialog", { name: "Как часто?" });
    if (after !== null) fireEvent.click(screen.getByRole("radio", { name: `${after} дней` }));
    fireEvent.click(screen.getByRole("button", { name: after === null ? "Не делать заказ регулярным" : "Готово" }));
    if (retry) {
      await screen.findByText("Не удалось сохранить период");
      expect(screen.getByRole<HTMLInputElement>("radio", { name: `${after} дней` }).checked).toBe(true);
      fireEvent.click(screen.getByRole("button", { name: "Повторить" }));
    }
    await waitFor(() => expect(refreshed).toBeGreaterThanOrEqual(2));
    await waitFor(() =>
      expect(
        router.options.context.qc
          .getQueriesData<RegularState>({ queryKey: ["shop", "korzina-demo-test2", "regular-orders"] })
          .some(([key, data]) => key.at(-1) === revision && data?.cartRevision === revision),
      ).toBe(true),
    );
    // The new revision has loaded while the old read is still pending: no close/reopen flash either.
    expect(screen.queryByRole("dialog", { name: "Как часто?" })).toBeNull();
    finishOldRead(Response.json(regular));
    await waitFor(() => expect(router.options.context.qc.isMutating()).toBe(0));
    await waitFor(() => expect(router.options.context.qc.isFetching()).toBe(0));
    expect(screen.queryByRole("dialog", { name: "Как часто?" })).toBeNull();
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /Напоминания|Повторять|Сделать/i }).checked).toBe(
      after !== null,
    );
    const input = { period: after, expectedVersion: 1, programVersion: 1, expectedRevision: 1 };
    expect(commands).toEqual(retry ? [input, input] : [input]);
    expect(keys[0]).toBeTruthy();
    if (retry) expect(keys[1]).toBe(keys[0]);
    fireEvent.click(screen.getByRole("checkbox", { name: /Напоминания|Повторять|Сделать/i }));
    await screen.findByRole("dialog", { name: "Как часто?" });
    expect(screen.getByRole<HTMLInputElement>("radio", { name: `${after ?? 7} дней` }).checked).toBe(true);
  },
);
