import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";
import { useEffect } from "react";
import { bootstrap } from "../../app/bootstrap";
import { buyerStorefrontHeaders } from "../../app/cabinet-storefront";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import type {
  FavoriteChoiceInput,
  FavoriteConfirmation,
  FavoriteProductPage,
  FavoriteProductStatus,
} from "../../shared/contracts/favorite-product";
import { checkResponse, HttpError } from "../../shared/http-error";
import { commandHeaders, shopApi, shopKey } from "../../shared/shop-api";

export const favoriteKey = ["shop", shopKey, "favorite-product"] as const;
const buyer = shopApi.api["favorite-product"];
export type PublicTerms = InferResponseType<typeof buyer.terms.$get>;
export type Prices = InferResponseType<typeof buyer.prices.$get>;
export class RateLimit extends HttpError {
  constructor(public until: number) {
    super(429, "Слишком много запросов. Попробуйте позже");
  }
}
export async function readResponse<T>(response: Response): Promise<T> {
  if (response.status === 429) {
    const raw = response.headers.get("Retry-After") ?? "1";
    const seconds = Number(raw);
    throw new RateLimit(Number.isFinite(seconds) ? Date.now() + seconds * 1000 : Date.parse(raw) || Date.now() + 1000);
  }
  await checkResponse(response);
  return response.json();
}
export async function buyerRequest<T>(path: string, body?: unknown, key?: string, signal?: AbortSignal) {
  const epoch = buyerSessionEpoch();
  const url = new URL(`/api/favorite-product${path}`, location.origin);
  if (bootstrap) url.searchParams.set("shop", bootstrap.slug);
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    signal,
    headers: {
      ...buyerStorefrontHeaders(),
      ...(body !== undefined && { "Content-Type": "application/json" }),
      ...(key && commandHeaders(key)),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await readResponse<T>(response);
  if (epoch !== buyerSessionEpoch()) throw new HttpError(401, "Сессия изменилась");
  return data;
}
export function usePublicTerms(enabled = true) {
  return useQuery({
    queryKey: [...favoriteKey, "terms"],
    enabled: enabled && !!bootstrap?.features.favoriteProduct,
    staleTime: Infinity,
    retry: false,
    initialData: !bootstrap?.favoriteProductPublished
      ? () => ({
          currency: bootstrap?.adminSettings?.currency ?? "RUB",
          timeZone: bootstrap?.timeZone ?? "UTC",
          program: null,
          programRevision: null,
        })
      : undefined,
    queryFn: ({ signal }) => buyerRequest<PublicTerms>("/terms", undefined, undefined, signal),
  });
}
function useServerBoundary(at: number | null | undefined, refresh: () => Promise<unknown>) {
  useEffect(() => {
    if (!at) return;
    let id: number;
    const tick = () => {
      const delay = at - Date.now() + 100;
      if (delay > 0) id = window.setTimeout(tick, Math.min(2147483647, delay));
      else if (document.visibilityState === "visible") void refresh();
    };
    tick();
    return () => clearTimeout(id);
  }, [at, refresh]);
}
export function useFavoriteStatus(enabled: boolean) {
  const q = useQuery({
    queryKey: [...favoriteKey, "self", buyerSessionEpoch()],
    enabled,
    retry: false,
    queryFn: ({ signal }) => buyerRequest<FavoriteProductStatus>("", undefined, undefined, signal),
  });
  useServerBoundary(enabled && !q.error ? q.data?.nextChangeAt : null, q.refetch);
  return q;
}
export function useFavoritePrices(enabled: boolean) {
  return useQuery({
    queryKey: [...favoriteKey, "prices", buyerSessionEpoch()],
    enabled,
    staleTime: Infinity,
    retry: false,
    queryFn: ({ signal }) => buyerRequest<Prices>("/prices", undefined, undefined, signal),
  });
}
export function useFavoriteProducts(q: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: [...favoriteKey, "products", buyerSessionEpoch(), q],
    enabled,
    retry: false,
    initialPageParam: "",
    queryFn: ({ signal, pageParam }) =>
      buyerRequest<FavoriteProductPage>(
        `/products?${new URLSearchParams({ q, ...(pageParam && { cursor: pageParam }) })}`,
        undefined,
        undefined,
        signal,
      ),
    getNextPageParam: (page) => page.next ?? undefined,
  });
}
export function useConfirmation(
  variantId: string | undefined,
  action: FavoriteChoiceInput["action"],
  enabled: boolean,
) {
  const q = useQuery({
    queryKey: [...favoriteKey, "confirmation", buyerSessionEpoch(), variantId, action],
    enabled: enabled && !!variantId,
    retry: false,
    queryFn: ({ signal }) =>
      buyerRequest<FavoriteConfirmation>(
        `/confirmation/${encodeURIComponent(variantId!)}?action=${action}`,
        undefined,
        undefined,
        signal,
      ),
  });
  useServerBoundary(enabled && !q.error ? q.data?.refreshAt : null, q.refetch);
  return q;
}
export function useFavoriteActor(enabled: boolean) {
  return useQuery({
    queryKey: ["shop", shopKey, "live-session"],
    enabled,
    staleTime: 60_000,
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await shopApi.api.auth.session.$get({}, { init: { signal } });
      await checkResponse(response);
      return (await response.json()).subject ?? null;
    },
  });
}
