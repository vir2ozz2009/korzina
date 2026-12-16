import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { bootstrap } from "../../app/bootstrap";
import type { catalogListContract, catalogProductContract } from "../../shared/contracts/catalog";
import type { CatalogFilters } from "../../shared/contracts/catalog-list";
import type { MaterialDraft, MaterialKind } from "../../shared/contracts/materials";
import { type Links, type MaterialProduct, materialRequest, type Preview } from "./request";

const root = (store: string) => ["materials", store] as const;

export type { Links, MaterialProduct, Preview };
export { materialRequest };
export function useSellerMaterials(store: string, kind: MaterialKind) {
  return useInfiniteQuery({
    queryKey: [...root(store), kind],
    retry: false,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) =>
      (await import("../../shared/contracts/materials")).materialPage.parse(
        await materialRequest(store, `/${kind}${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`, {
          signal,
        }),
      ),
    getNextPageParam: (page) => page.next ?? undefined,
  });
}
export function useSellerMaterial(store: string, kind: MaterialKind, id?: string) {
  return useQuery({
    queryKey: [...root(store), kind, id],
    enabled: !!id,
    retry: false,
    staleTime: 0,
    queryFn: async ({ signal }) =>
      (await import("../../shared/contracts/materials")).materialContract.parse(
        await materialRequest(store, `/${kind}/${encodeURIComponent(id ?? "")}`, { signal }),
      ),
  });
}
export function previewMaterial(store: string, kind: MaterialKind, draft: MaterialDraft, id?: string) {
  return materialRequest<Preview>(store, `/${kind}/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ draft, id }),
  });
}
export function useMaterialLinks(store: string, id?: string) {
  return useQuery({
    queryKey: [...root(store), "links", id],
    enabled: !!id,
    retry: false,
    queryFn: ({ signal }) => materialRequest<Links>(store, `/links/${encodeURIComponent(id ?? "")}`, { signal }),
  });
}
export function useMaterialProducts(store: string, ids: string[]) {
  return useQuery({
    queryKey: [...root(store), "products", ids],
    retry: false,
    queryFn: ({ signal }) =>
      materialRequest<MaterialProduct[]>(store, `/products?ids=${encodeURIComponent(ids.join(","))}`, { signal }),
  });
}
export function useInvalidateMaterials(store: string) {
  const client = useQueryClient();
  return () => {
    const refreshed = client.invalidateQueries({ queryKey: root(store) });
    if (bootstrap?.slug === store)
      void client.invalidateQueries({
        queryKey: ["shop"],
        predicate: ({ queryKey }) =>
          ["materials-home", "collections", "collection"].includes(String(queryKey[2])) ||
          (queryKey[2] === "product-list" && String(queryKey[3]).startsWith("collection:")),
      });
    return refreshed;
  };
}

export function usePreviewProduct(store: string, id?: string) {
  return useQuery({
    queryKey: ["materials", store, "preview-product", id],
    enabled: !!id,
    retry: false,
    queryFn: ({ signal }) =>
      materialRequest<z.infer<typeof catalogProductContract>>(store, `/product/${encodeURIComponent(id ?? "")}`, {
        signal,
      }),
  });
}
export function usePreviewCollection(store: string, draft: MaterialDraft, filters: CatalogFilters, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["materials", store, "preview-page", draft, filters],
    enabled,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p: z.infer<typeof catalogListContract>) => p.next ?? undefined,
    queryFn: ({ signal, pageParam }) =>
      materialRequest<z.infer<typeof catalogListContract>>(store, "/collections/preview-page", {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft, input: { ...filters, cursor: pageParam } }),
      }),
  });
}

export function useSellerHome(store: string, enabled: boolean) {
  return useQuery({
    queryKey: [...root(store), "home"],
    enabled,
    retry: false,
    queryFn: ({ signal }) => materialRequest<{ banners: { id: string }[] }>(store, "/home", { signal }),
  });
}
export function loadMaterial(store: string, id: string) {
  return materialRequest<import("../../shared/contracts/materials").Material>(
    store,
    `/collections/${encodeURIComponent(id)}`,
  );
}
