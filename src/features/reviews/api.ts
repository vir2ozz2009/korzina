import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { bootstrap } from "../../app/bootstrap";
import { buyerStorefrontHeaders } from "../../app/cabinet-storefront";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import type {
  OwnReviews,
  PrivateReview,
  PublicReviews,
  ReviewPage,
  ReviewSettings,
} from "../../shared/contracts/reviews";
import { checkResponse, HttpError } from "../../shared/http-error";
import { shopKey } from "../../shared/shop-api";
import { sellerSessionHeaders } from "../seller";
import { recordReviewAccess, reviewAccessGeneration } from "./access";
export const reviewsKey = ["shop", shopKey, "reviews"] as const;
export type ReviewRequest = <T>(path: string, body?: unknown, key?: string, signal?: AbortSignal) => Promise<T>;
export function reviewRequest(store?: string): ReviewRequest {
  return async <T>(path: string, body?: unknown, key?: string, signal?: AbortSignal): Promise<T> => {
    const accessGeneration = reviewAccessGeneration(store);
    const epoch = buyerSessionEpoch(),
      url = new URL(`/api/${store ? "seller/" : ""}reviews${path}`, location.origin);
    if (store) url.searchParams.set("store", store);
    else if (bootstrap) url.searchParams.set("shop", bootstrap.slug);
    const response = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
      cache: "no-store",
      headers: {
        ...(store ? sellerSessionHeaders() : buyerStorefrontHeaders()),
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(key && { "Idempotency-Key": key }),
      },
    });
    if (!store && epoch !== buyerSessionEpoch()) throw new HttpError(401, "Сессия изменилась");
    if (!path.startsWith("/public/")) {
      if (accessGeneration !== reviewAccessGeneration(store)) throw new HttpError(403, "Доступ к отзывам изменился");
      if (response.status === 401 || response.status === 403) recordReviewAccess(store, false);
      else if (response.ok) recordReviewAccess(store, true);
    }
    await checkResponse(response);
    return response.json();
  };
}
export function useOwnReviews(order: number, enabled = true) {
  return useQuery({
    queryKey: [...reviewsKey, "own", order],
    enabled,
    retry: false,
    refetchOnWindowFocus: "always",
    staleTime: 0,
    queryFn: ({ signal }) => reviewRequest()<OwnReviews>(`?order=${order}`, undefined, undefined, signal),
  });
}
export function usePublicReviews(product: string, full = false) {
  return useInfiniteQuery({
    queryKey: [...reviewsKey, "public", product, full],
    retry: false,
    refetchOnWindowFocus: "always",
    staleTime: 30_000,
    refetchOnMount: "always",
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      reviewRequest()<PublicReviews>(
        `/public/${encodeURIComponent(product)}?${new URLSearchParams({ limit: full ? "20" : "2", ...(pageParam && { cursor: pageParam }) })}`,
        undefined,
        undefined,
        signal,
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}
export const sellerReviewKey = (store: string, account: string) => ["seller-reviews", store, account] as const;
export function useReviewSettings(store: string, account: string, enabled = true) {
  return useQuery({
    queryKey: [...sellerReviewKey(store, account), "settings"],
    enabled,
    retry: false,
    refetchOnWindowFocus: "always",
    queryFn: ({ signal }) => reviewRequest(store)<ReviewSettings>("/settings", undefined, undefined, signal),
  });
}
export function useSellerReviews(
  store: string,
  account: string,
  search: string,
  product: string,
  filter: string,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: [...sellerReviewKey(store, account), "list", search, product, filter],
    enabled,
    retry: false,
    refetchOnWindowFocus: "always",
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      reviewRequest(store)<ReviewPage<PrivateReview>>(
        `?${new URLSearchParams({ search, filter, ...(product && { product }), ...(pageParam && { cursor: pageParam }) })}`,
        undefined,
        undefined,
        signal,
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}
export function useRefreshReviews(store?: string) {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: reviewsKey }),
      client.invalidateQueries({ queryKey: ["seller-reviews", ...(store ? [store] : [])] }),
      client.invalidateQueries({
        queryKey: ["seller-catalog", ...(store ? [store] : [])],
        predicate: (q) => q.queryKey[2] === "products",
      }),
      client.invalidateQueries({
        queryKey: ["shop"],
        predicate: (q) =>
          ["offers", "product-list", "catalog-search", "shopping-search", "favorites", "product"].includes(
            String(q.queryKey[2]),
          ),
      }),
    ]);
}
