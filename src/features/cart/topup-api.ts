import { infiniteQueryOptions, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { buyerSessionEpoch, subscribeBuyerSession } from "../../shared/buyer-session-epoch";
import { checkResponse } from "../../shared/http-error";
import { shopApi, shopKey } from "../../shared/shop-api";

type Input = NonNullable<Parameters<typeof shopApi.api.checkout.topup.$get>[0]>["query"];

export function useTopupBuyer() {
  return useSyncExternalStore(subscribeBuyerSession, buyerSessionEpoch);
}

async function read(input: Input, signal: AbortSignal) {
  const response = await shopApi.api.checkout.topup.$get({ query: input }, { init: { signal } });
  await checkResponse(response);
  return response.json();
}

export function useCartTopup(
  epoch: number,
  goal: string,
  version: readonly number[],
  enabled: boolean,
  order: () => string[] | undefined,
) {
  return useQuery({
    queryKey: ["shop", shopKey, "cart-topup", epoch, goal, ...version],
    enabled,
    gcTime: 0,
    retry: false,
    refetchOnReconnect: false,
    queryFn: ({ signal }) => read({ goal, order: order()?.join(",") }, signal),
  });
}

export function useTopupProducts(
  epoch: number,
  input: { product?: string; offer?: string; goal?: string },
  version: readonly number[],
  enabled: boolean,
) {
  return useInfiniteQuery(
    infiniteQueryOptions({
      queryKey: ["shop", shopKey, "topup-products", epoch, input, ...version],
      enabled,
      gcTime: 0,
      staleTime: 0,
      retry: false,
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (page: Awaited<ReturnType<typeof read>>) => page.next ?? undefined,
      queryFn: ({ signal, pageParam }) => read({ ...input, after: pageParam }, signal),
    }),
  );
}
