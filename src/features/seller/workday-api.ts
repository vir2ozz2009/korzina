import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SellerOrderCalendar, SellerPackingList, SellerWorkday } from "../../shared/contracts/workday";
import { HttpError } from "../../shared/http-error";
import { sellerOrdersRequest as request, sellerOrdersKey as root } from "./orders-request";
export function useSellerWorkday(store: string, money: boolean, enabled = true, account = "") {
  const client = useQueryClient();
  const key = [...root(store), "workday", money, account] as const;
  return useQuery({
    queryKey: key,
    enabled,
    queryFn: async ({ signal }): Promise<SellerWorkday> => {
      const previous = client.getQueryData<SellerWorkday>(key);
      const result: SellerWorkday | { unchanged: true } = await (
        await request(store, "/workday", { version: previous?.version }, { signal })
      ).json();
      if ("unchanged" in result) {
        if (!previous) throw new Error("Сводка недоступна");
        return previous;
      }
      return result;
    },
  });
}
export function useSellerPacking(store: string, day?: string, enabled = true, account = "") {
  const client = useQueryClient();
  const key = [...root(store), "packing", day, account] as const;
  const query = useQuery({
    queryKey: key,
    enabled,
    queryFn: async ({ signal }): Promise<SellerPackingList> =>
      (await request(store, "/packing", { day }, { signal })).json(),
  });
  const more = useMutation({
    mutationFn: async (cursor: string) => {
      const next: SellerPackingList = await (await request(store, "/packing", { day, cursor })).json();
      client.setQueryData<SellerPackingList>(key, (previous) => {
        if (
          !previous?.past ||
          !next.past ||
          previous.rev !== next.rev ||
          previous.today !== next.today ||
          previous.past.cursor !== cursor
        )
          return previous;
        return { ...previous, past: { ...next.past, rows: [...previous.past.rows, ...next.past.rows] } };
      });
    },
    onError: (error) => {
      if (error instanceof HttpError && error.code === "VALIDATION") void query.refetch();
    },
  });
  return { ...query, more };
}
export function useSellerCalendar(store: string, month?: string) {
  const client = useQueryClient();
  const key = [...root(store), "calendar", month] as const;
  return useQuery({
    queryKey: key,
    // Let a month already in flight fill its cache even if the user leaves the screen.
    queryFn: async (): Promise<SellerOrderCalendar> => {
      const previous = client.getQueryData<SellerOrderCalendar>(key);
      const result: SellerOrderCalendar | { unchanged: true } = await (
        await request(store, "/calendar", { month, version: previous?.version })
      ).json();
      if (!("unchanged" in result)) return result;
      if (!previous) throw new Error("Календарь недоступен");
      return previous;
    },
  });
}
