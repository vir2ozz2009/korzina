import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { CustomerRef, CustomerSummary } from "../../shared/contracts/customer";
import { sellerHttp } from "./http";

function sellerCustomerUrl(store: string, path: string) {
  const result = new URL(`/api/seller/${path}`, location.origin);
  result.searchParams.set("store", store);
  return result;
}

export function useCustomers(store: string, query: string, inactiveDays: string) {
  return useInfiniteQuery({
    queryKey: ["seller-customers", store, "list", query, inactiveDays],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({
      signal,
      pageParam,
    }): Promise<{
      items: Array<
        Pick<CustomerRef, "id" | "displayName" | "phone" | "confirmed" | "lastOrderAt" | "telegramUsername"> & {
          inProgress: number;
        }
      >;
      totalCount: number;
      eligibleCount: number;
      revision: string;
      filterDate: string;
      nextCursor: string | null;
    }> => {
      const target = sellerCustomerUrl(store, "customers");
      if (query) target.searchParams.set("query", query);
      if (inactiveDays) target.searchParams.set("inactiveDays", inactiveDays);
      if (pageParam) target.searchParams.set("cursor", pageParam);
      return (await sellerHttp(target, { signal, cache: "no-store" })).json();
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  });
}

export function useCustomer(store: string, id: string) {
  return useQuery({
    queryKey: ["seller-customers", store, id],
    queryFn: async ({ signal }): Promise<{ customer: CustomerRef; summary: CustomerSummary }> =>
      (
        await sellerHttp(sellerCustomerUrl(store, `customers/${encodeURIComponent(id)}`), { signal, cache: "no-store" })
      ).json(),
    retry: false,
  });
}

export function useCustomerOrders(store: string, id: string, filter = "all") {
  return useInfiniteQuery({
    queryKey: ["seller-customers", store, id, "orders", filter],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({
      signal,
      pageParam,
    }): Promise<{
      items: { number: number; createdAt: number; stage: string; totalMinor?: number; currency?: string }[];
      nextCursor: string | null;
    }> => {
      const target = sellerCustomerUrl(store, `customers/${encodeURIComponent(id)}/orders`);
      target.searchParams.set("filter", filter);
      if (pageParam) target.searchParams.set("cursor", pageParam);
      return (await sellerHttp(target, { signal, cache: "no-store" })).json();
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  });
}
