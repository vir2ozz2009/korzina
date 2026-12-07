import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CustomerRef, CustomerSummary } from "../../shared/contracts/customer";
import type { PersonalOfferInput } from "../../shared/contracts/personal-offer";
import type { PromoTerms } from "../../shared/contracts/promo";
import { HttpError } from "../../shared/http-error";
import { commandHeaders } from "../../shared/shop-api";
import { sellerHttp } from "./http";

export type Offer = {
  source?: "referral";
  id: string;
  revision: number;
  terms: PromoTerms;
  goal: "next" | "permanent";
  status: string;
  expiresAt: number | null;
  recipientId: string;
  recipientName: string;
  recipientPhone: string | null;
  usedCount: number;
};
export function sellerCustomerUrl(store: string, path: string) {
  const result = new URL(`/api/seller/${path}`, location.origin);
  result.searchParams.set("store", store);
  return result;
}
export function useCustomers(store: string, query: string, inactiveDays: string, enabled = true, minimal = false) {
  return useInfiniteQuery({
    queryKey: ["seller-customers", store, "list", query, inactiveDays, minimal],
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({
      signal,
      pageParam,
    }): Promise<{
      items: Array<
        Pick<CustomerRef, "id" | "displayName" | "phone" | "confirmed" | "telegramUsername"> & {
          lastOrderAt?: string;
          inProgress?: number;
        }
      >;
      totalCount: number;
      eligibleCount: number;
      revision: string;
      filterDate: string;
      nextCursor: string | null;
    }> => {
      const target = sellerCustomerUrl(store, minimal ? "personal-offers/audience" : "customers");
      if (query) target.searchParams.set("query", query);
      if (inactiveDays) target.searchParams.set("inactiveDays", inactiveDays);
      if (pageParam) target.searchParams.set("cursor", pageParam);
      return (await sellerHttp(target, { signal, cache: "no-store" })).json();
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  });
}
export function usePersonalRegistry(store: string, filter: "active" | "history", query: string) {
  return useInfiniteQuery({
    queryKey: ["seller-personal-offers", store, "registry", filter, query],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({
      signal,
      pageParam,
    }): Promise<{ currency: string; items: Offer[]; nextCursor: string | null }> => {
      const target = sellerCustomerUrl(store, "personal-offers");
      target.searchParams.set("filter", filter);
      if (query) target.searchParams.set("query", query);
      if (pageParam) target.searchParams.set("cursor", pageParam);
      return (await sellerHttp(target, { signal, cache: "no-store" })).json();
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  });
}
export function usePersonalDetail(store: string, id: string) {
  return useQuery({
    queryKey: ["seller-personal-offers", store, "detail", id],
    retry: false,
    queryFn: async ({
      signal,
    }): Promise<
      Offer & {
        currency: string;
        scopeNames: string[];
        usedCount: number;
        issuedAt: number;
        batchId: string | null;
        allowedActions: { revoke: boolean };
      }
    > =>
      (
        await sellerHttp(sellerCustomerUrl(store, `personal-offers/${encodeURIComponent(id)}`), {
          signal,
          cache: "no-store",
        })
      ).json(),
  });
}
export function usePersonalEvents(store: string, id: string) {
  return useInfiniteQuery({
    queryKey: ["seller-personal-offers", store, "events", id],
    initialPageParam: undefined as string | undefined,
    retry: false,
    queryFn: async ({
      signal,
      pageParam,
    }): Promise<{
      items: {
        id: string;
        type: string;
        occurredAt: number;
        actorLabel: string;
        orderRef?: number;
        orderTotalMinor?: number;
        orderCurrency?: string;
        offerRevision?: number;
      }[];
      nextCursor: string | null;
    }> => {
      const target = sellerCustomerUrl(store, `personal-offers/${encodeURIComponent(id)}/events`);
      if (pageParam) target.searchParams.set("cursor", pageParam);
      return (await sellerHttp(target, { signal, cache: "no-store" })).json();
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}
export function useOfferRecipients(store: string, query: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["seller-personal-offers", store, "recipients", query],
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({
      signal,
      pageParam,
    }): Promise<{
      items: { id: string; displayName: string; phone: string | null; lastOrderAt: number }[];
      nextCursor: string | null;
    }> => {
      const target = sellerCustomerUrl(store, "personal-offers/recipients");
      if (query) target.searchParams.set("query", query);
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
export function usePersonalOfferCatalog(store: string) {
  return useQuery({
    queryKey: ["seller-personal-offers", store, "catalog"],
    queryFn: async ({
      signal,
    }): Promise<{
      currency: string;
      variants: { id: string; name: string; productId: string; productName: string }[];
      categories: { id: string; name: string }[];
    }> => {
      const [list, catalog] = await Promise.all([
        sellerHttp(sellerCustomerUrl(store, "promotions"), { signal }),
        sellerHttp(sellerCustomerUrl(store, "promotions/catalog"), { signal }),
      ]);
      return { ...(await catalog.json()), currency: ((await list.json()) as { currency: string }).currency };
    },
    retry: false,
  });
}
export function useCustomerOffers(store: string, id: string, enabled: boolean) {
  return useQuery({
    queryKey: ["seller-personal-offers", store, id],
    enabled,
    queryFn: async ({
      signal,
    }): Promise<{ currency: string; items: Offer[]; permanent: Pick<Offer, "id" | "revision" | "terms"> | null }> => {
      const target = sellerCustomerUrl(store, "personal-offers");
      target.searchParams.set("recipientId", id);
      return (await sellerHttp(target, { signal, cache: "no-store" })).json();
    },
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
export function useIssuePersonalOffer(store: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      input,
      key,
    }: {
      input: PersonalOfferInput;
      key: string;
    }): Promise<{ id: string; notification: string }> =>
      (
        await sellerHttp(sellerCustomerUrl(store, "personal-offers"), {
          method: "POST",
          headers: { "Content-Type": "application/json", ...commandHeaders(key) },
          body: JSON.stringify(input),
        })
      ).json(),
    onSuccess: () => client.invalidateQueries({ queryKey: ["seller-personal-offers", store] }),
    onError: (error) => {
      if (error instanceof HttpError && error.status === 409)
        void client.invalidateQueries({ queryKey: ["seller-personal-offers", store] });
    },
  });
}
export function useRevokePersonalOffer(store: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, revision, key }: { id: string; revision: number; key: string }) =>
      (
        await sellerHttp(sellerCustomerUrl(store, `personal-offers/${encodeURIComponent(id)}/revoke`), {
          method: "POST",
          headers: { "Content-Type": "application/json", ...commandHeaders(key) },
          body: JSON.stringify({ expectedRevision: revision }),
        })
      ).json(),
    onSuccess: () => client.invalidateQueries({ queryKey: ["seller-personal-offers", store] }),
  });
}
