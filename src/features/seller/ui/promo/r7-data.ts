import { useQuery } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";
import type { api } from "../../../../shared/api";
import type { CashbackProgram } from "../../../../shared/contracts/cashback";
import type { SellerFavoriteProgram } from "../../../../shared/contracts/favorite-product";
import { checkResponse } from "../../../../shared/http-error";
import { commandHeaders } from "../../../../shared/shop-api";
import { sellerSessionHeaders } from "../../api";
import { type PromoList, promoRequest } from "./api";
import type { ProgramKey } from "./mechanics";
export type RegularPage = InferResponseType<(typeof api.api.seller)["regular-orders"]["$get"]>;
export type FriendsPage = InferResponseType<typeof api.api.seller.referrals.$get>;
export type Programs = {
  cashback: CashbackProgram;
  favorite: SellerFavoriteProgram;
  regular: RegularPage;
  friends: FriendsPage;
};
export const programPaths = {
  cashback: "cashback",
  favorite: "favorite-product",
  regular: "regular-orders",
  friends: "referrals",
};
export async function programRequest<T>(
  store: string,
  key: ProgramKey,
  body?: unknown,
  attempt?: string,
  suffix = "",
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`/api/seller/${programPaths[key]}${suffix}?${new URLSearchParams({ store })}`, {
    method: body === undefined ? "GET" : "POST",
    signal,
    headers: {
      ...sellerSessionHeaders(),
      ...(body !== undefined && { "Content-Type": "application/json", ...commandHeaders(attempt) }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  await checkResponse(response);
  return response.json();
}
export function useProgramRead<K extends ProgramKey>(store: string, account: string, key: K, enabled = true) {
  return useQuery({
    queryKey: ["r7-program", store, account, key],
    enabled,
    retry: false,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    queryFn: ({ signal }) => programRequest<Programs[K]>(store, key, undefined, undefined, "", signal),
  });
}
async function readRegistry(store: string, statuses: string[], signal: AbortSignal) {
  const offers: PromoList["offers"] = [],
    prices: PromoList["prices"] = [];
  let data: PromoList | undefined;
  for (const status of statuses) {
    let offset = 0;
    do {
      if (signal.aborted) throw signal.reason;
      data = await promoRequest<PromoList>(store, "", { status, offset: String(offset) });
      offers.push(...data.offers.filter((o) => o.status === status || o.personalListing?.status === status));
      prices.push(...data.prices.filter((p) => p.status === status));
      if (data.nextOffset !== null && data.nextOffset <= offset) throw new Error("Не удалось загрузить все акции");
      offset = data.nextOffset ?? 0;
    } while (data.nextOffset !== null);
  }
  if (!data) throw new Error("Не удалось загрузить акции");
  if (statuses.includes("draft") && !offers.some((o) => o.terms.kind === "automatic" && o.terms.delivery)) {
    const { offer } = await promoRequest<{ offer: PromoList["offers"][number] | null }>(store, "/delivery-policy");
    if (offer) offers.push(offer);
  }
  return {
    ...data,
    offers: [...new Map(offers.map((o) => [o.id, o])).values()],
    prices: [...new Map(prices.map((p) => [p.variantId, p])).values()],
  };
}
export function usePromotionRegistry(store: string, account: string, enabled = true) {
  return useQuery({
    queryKey: ["seller-promotions", store, account, "list", "r7-registry"],
    enabled,
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    queryFn: ({ signal }) => readRegistry(store, ["active", "scheduled", "draft"], signal),
  });
}
export function usePromotionHistory(store: string, account: string, enabled: boolean) {
  return useQuery({
    queryKey: ["seller-promotions", store, account, "list", "r7-history"],
    retry: false,
    enabled,
    queryFn: ({ signal }) => readRegistry(store, ["ended", "disabled", "used", "expired", "revoked"], signal),
  });
}
