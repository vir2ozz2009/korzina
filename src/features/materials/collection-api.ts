import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";
import { buyerStorefrontOpen } from "../../app/bootstrap";
import { checkResponse } from "../../shared/http-error";
import { shopApi, shopKey } from "../../shared/shop-api";
export function useCollections(enabled = true) {
  return useInfiniteQuery({
    queryKey: ["shop", shopKey, "collections"],
    enabled: enabled && buyerStorefrontOpen,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page: InferResponseType<typeof shopApi.api.materials.collections.$get>) =>
      page.next ?? undefined,
    queryFn: async ({ pageParam, signal }) => {
      const res = await shopApi.api.materials.collections.$get({ query: { cursor: pageParam } }, { init: { signal } });
      await checkResponse(res);
      return (await import("../../shared/contracts/materials")).materialPage.parse(await res.json());
    },
  });
}
export function usePublicCollection(id: string) {
  return useQuery({
    queryKey: ["shop", shopKey, "collection", id],
    retry: false,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const res = await shopApi.api.materials.collections[":id"].$get({ param: { id } }, { init: { signal } });
      await checkResponse(res);
      return (await import("../../shared/contracts/materials")).materialContract.parse(await res.json());
    },
  });
}
