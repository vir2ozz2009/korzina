import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { bootstrap, buyerStorefrontOpen } from "../../app/bootstrap";
import { queryPolicy } from "../../app/query-defaults";
import type { CatalogFilters } from "../../shared/contracts/catalog-list";
import { bundlePageContract, offerSignalsContract, salePageContract } from "../../shared/contracts/storefront-offers";
import { checkResponse } from "../../shared/http-error";
import { shopApi, shopKey } from "../../shared/shop-api";
import { resolveDocumentImage } from "./document-images";

const keys = ["shop", shopKey, "storefront-offers"] as const;
function useDeadline(at: number | null | undefined) {
  const client = useQueryClient();
  useEffect(() => {
    if (at == null) return;
    const timer = setTimeout(
      () => void client.invalidateQueries({ queryKey: keys }),
      Math.min(2147483647, Math.max(0, at - Date.now() + 20)),
    );
    return () => clearTimeout(timer);
  }, [at, client]);
}
export function useOfferSignals(enabled = true) {
  const query = useQuery({
    queryKey: [...keys, "signals"],
    ...queryPolicy.stock,
    enabled: enabled && buyerStorefrontOpen,
    refetchOnWindowFocus: "always",
    queryFn: async ({ signal }) => {
      const response = await shopApi.api.catalog["offer-signals"].$get({}, { init: { signal } });
      await checkResponse(response);
      return offerSignalsContract.parse(await response.json());
    },
  });
  useDeadline(query.data?.validUntil);
  return query;
}
export function useSales(filters: CatalogFilters = {}, enabled = true) {
  const query = useInfiniteQuery({
    queryKey: [...keys, "sale", filters],
    ...queryPolicy.stock,
    enabled: enabled && buyerStorefrontOpen,
    refetchOnWindowFocus: "always",
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p: ReturnType<typeof salePageContract.parse>) => p.next ?? undefined,
    queryFn: async ({ pageParam, signal }) => {
      const response = await shopApi.api.catalog.sales.$get(
        { query: { ...filters, min: filters.min?.toString(), max: filters.max?.toString(), cursor: pageParam } },
        { init: { signal } },
      );
      await checkResponse(response);
      const data = salePageContract.parse(await response.json());
      return {
        ...data,
        items: data.items.map((item) => ({
          ...item,
          image: resolveDocumentImage(item.image, bootstrap?.mediaOrigin ?? ""),
        })),
      };
    },
  });
  useDeadline(query.data?.pages[0]?.validUntil);
  return query;
}
export function useBundles() {
  const query = useInfiniteQuery({
    queryKey: [...keys, "bundles"],
    ...queryPolicy.stock,
    enabled: buyerStorefrontOpen,
    refetchOnWindowFocus: "always",
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p: ReturnType<typeof bundlePageContract.parse>) => p.next ?? undefined,
    queryFn: async ({ pageParam, signal }) => {
      const response = await shopApi.api.catalog.bundles.$get({ query: { cursor: pageParam } }, { init: { signal } });
      await checkResponse(response);
      const data = bundlePageContract.parse(await response.json());
      return {
        ...data,
        items: data.items.map((item) => ({
          ...item,
          components: item.components.map((c) => ({
            ...c,
            image: resolveDocumentImage(c.image, bootstrap?.mediaOrigin ?? ""),
          })),
        })),
      };
    },
  });
  useDeadline(query.data?.pages[0]?.validUntil);
  return query;
}
