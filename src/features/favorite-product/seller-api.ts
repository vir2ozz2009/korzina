import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";
import type { api } from "../../shared/api";
import type { FavoriteProductPage, SellerFavoriteProgram } from "../../shared/contracts/favorite-product";
import { commandHeaders } from "../../shared/shop-api";
import { sellerSessionHeaders } from "../seller";
import { readResponse } from "./api";

type Endpoint = (typeof api.api.seller)["favorite-product"];
export type SellerCommand = Parameters<Endpoint["$post"]>[0]["json"];
export type ExampleInput = Parameters<Endpoint["example"]["$post"]>[0]["json"];
export function sellerRequest(store: string) {
  return async <T>(path: string, body?: unknown, key?: string, signal?: AbortSignal): Promise<T> => {
    const url = new URL(`/api/seller/favorite-product${path}`, location.origin);
    url.searchParams.set("store", store);
    return readResponse<T>(
      await fetch(url, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          ...sellerSessionHeaders(),
          ...(body !== undefined && { "Content-Type": "application/json" }),
          ...(key && commandHeaders(key)),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      }),
    );
  };
}
export function useProgram(store: string, account: string) {
  return useQuery({
    queryKey: ["seller-favorite", store, account],
    queryFn: ({ signal }) => sellerRequest(store)<SellerFavoriteProgram>("", undefined, undefined, signal),
    retry: false,
  });
}
export function useSellerProducts(store: string, account: string, q: string) {
  return useInfiniteQuery({
    queryKey: ["seller-favorite", store, account, "products", q],
    retry: false,
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      sellerRequest(store)<FavoriteProductPage>(
        `/products?${new URLSearchParams({ q, ...(pageParam && { cursor: pageParam }) })}`,
        undefined,
        undefined,
        signal,
      ),
    getNextPageParam: (p) => p.next ?? undefined,
  });
}
export function useExample(store: string, account: string, input: ExampleInput) {
  return useQuery({
    queryKey: ["seller-favorite", store, account, "example", input],
    queryFn: ({ signal }) =>
      sellerRequest(store)<InferResponseType<Endpoint["example"]["$post"]>>("/example", input, undefined, signal),
    retry: false,
  });
}
