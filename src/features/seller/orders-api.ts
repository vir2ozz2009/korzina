import { type QueryFilters, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import type {
  SellerOrder,
  SellerOrderCommand,
  SellerOrderPage,
  SellerOrdersQuery,
} from "../../shared/contracts/seller-order";
import { HttpError } from "../../shared/http-error";
import { commandHeaders } from "../../shared/shop-api";
import { useShowcaseGeneration } from "../../shared/showcase-banner";
import { sellerOrdersRequest as request } from "./orders-request";

export { useSellerCalendar, useSellerPacking, useSellerWorkday } from "./workday-api";

import { sellerMoneyRefresh } from "./money-api";

const root = (store: string) => ["seller-orders", store] as const;
const orderKey = (store: string, number: number) => [...root(store), "order", number] as const;
const badgeKey = (store: string) => [...root(store), "badge"] as const;
type ListSelection = Omit<SellerOrdersQuery, "rev" | "cursor" | "cachedMoney">;
type CachedOrderPage = SellerOrderPage & { extra?: Pick<SellerOrderPage, "orders" | "cursor"> };

export function useSellerOrderList(store: string, selection: ListSelection, money: boolean, enabled = true) {
  const client = useQueryClient();
  const key = [...root(store), "list", selection, money] as const;
  const forceFirstPage = useRef(false);
  const list = useQuery({
    queryKey: key,
    enabled: !!store && enabled,
    queryFn: async ({ signal }): Promise<CachedOrderPage> => {
      const known = client.getQueryData<CachedOrderPage>(key);
      const fresh = forceFirstPage.current;
      const result: SellerOrderPage | { unchanged: true; timeZone?: string } = await (
        await request(
          store,
          "",
          { ...selection, rev: fresh ? undefined : known?.rev, cachedMoney: known && (known.money ? "1" : "0") },
          { signal },
        )
      ).json();
      signal.throwIfAborted();
      const previous = client.getQueryData<CachedOrderPage>(key);
      if ("unchanged" in result) {
        if (!previous) throw new Error("Список недоступен");
        return result.timeZone && result.timeZone !== previous.timeZone
          ? { ...previous, timeZone: result.timeZone }
          : previous;
      }
      forceFirstPage.current = false;
      client.setQueryData(badgeKey(store), { rev: result.rev, count: result.newlyPlaced });
      return !fresh &&
        previous?.rev === result.rev &&
        previous.cursor === result.cursor &&
        previous.timeZone === result.timeZone &&
        previous.money === result.money
        ? { ...result, extra: previous.extra }
        : result;
    },
  });
  const more = useMutation({
    mutationKey: key,
    mutationFn: async (cursor: string) => {
      const next: SellerOrderPage = await (await request(store, "", { ...selection, cursor })).json();
      client.setQueryData<CachedOrderPage>(key, (previous) => {
        if (
          !previous ||
          previous.rev !== next.rev ||
          previous.money !== next.money ||
          (previous.extra ?? previous).cursor !== cursor
        )
          return previous;
        return {
          ...previous,
          extra: { cursor: next.cursor, orders: [...(previous.extra?.orders ?? []), ...next.orders] },
        };
      });
    },
    onError: (error) => {
      if (error instanceof HttpError && error.code === "VALIDATION") {
        forceFirstPage.current = true;
        void client.invalidateQueries({ queryKey: key, exact: true });
      }
    },
  });
  return { list, more };
}

export function useSellerOrderBadge(store: string) {
  const client = useQueryClient();
  const key = badgeKey(store);
  return useQuery({
    queryKey: key,
    enabled: !!store,
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<{ rev: number; count: number }> => {
      const previous = client.getQueryData<{ rev: number; count: number }>(key);
      const result: { rev: number; count: number } | { unchanged: true } = await (
        await request(store, "/badge", { rev: previous?.rev }, { signal })
      ).json();
      if ("unchanged" in result) {
        if (!previous) throw new Error("Счётчик заказов недоступен");
        return previous;
      }
      return result;
    },
  });
}

export function useSellerOrder(store: string, number: number) {
  return useQuery({
    queryKey: orderKey(store, number),
    enabled: !!store && Number.isSafeInteger(number) && number > 0,
    queryFn: async ({ signal }): Promise<SellerOrder> => (await request(store, `/${number}`, {}, { signal })).json(),
  });
}

export function useSellerOrderCommand(store: string) {
  const generation = useRef(useShowcaseGeneration()).current;
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      number,
      command,
      key,
    }: {
      number: number;
      command: SellerOrderCommand;
      key: string;
    }): Promise<SellerOrder> =>
      (
        await request(
          store,
          `/${number}/transition`,
          {},
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...commandHeaders(key),
              ...(generation && { "X-Showcase-Generation": generation }),
            },
            body: JSON.stringify(command),
          },
        )
      ).json(),
    onSuccess: async (order) => {
      const affected = sellerOrderQueries(store, order.number);
      // Invalidating a first read with no cached data can reuse its in-flight response.
      await client.cancelQueries(affected);
      const key = orderKey(store, order.number);
      client.setQueryData<SellerOrder>(key, (previous) =>
        previous && previous.revision > order.revision ? previous : order,
      );
      void client.invalidateQueries(affected);
      void client.invalidateQueries(sellerMoneyRefresh(store));
    },
    onError: (error, { number }) => {
      if (error instanceof HttpError && (error.status === 409 || error.status === 403))
        void invalidateSellerOrders(client, store, number);
    },
  });
}

export async function sellerReceiptFile(
  store: string,
  number: number,
  id: string,
  signal: AbortSignal,
  kind = "receipts",
) {
  return (await request(store, `/${number}/${kind}/${id}`, {}, { signal })).blob();
}

export async function sellerOrdersSocket(store: string, signal: AbortSignal) {
  const { ticket }: { ticket: string } = await (
    await request(store, "/live-ticket", {}, { method: "POST", signal })
  ).json();
  const url = new URL("/api/seller/orders/live", location.origin);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("store", store);
  url.searchParams.set("ticket", ticket);
  return new WebSocket(url);
}

export function invalidateSellerOrders(
  client: ReturnType<typeof useQueryClient>,
  store: string,
  number?: number,
  cursor?: number,
) {
  return client.invalidateQueries(sellerOrderQueries(store, number, cursor));
}

function sellerOrderQueries(store: string, number?: number, cursor?: number): QueryFilters {
  return {
    queryKey: root(store),
    predicate: ({ queryKey, state }) => {
      if (queryKey[2] === "order") return number === undefined || queryKey[3] === number;
      if (cursor === undefined) return true;
      const data = state.data as { rev?: number } | undefined;
      return (data?.rev ?? -1) < cursor;
    },
  };
}
