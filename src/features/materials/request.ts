import type { InferResponseType } from "hono/client";
import { checkResponse } from "../../shared/http-error";
import type { shopApi } from "../../shared/shop-api";

type Endpoints = typeof shopApi.api.seller.materials;
export type Preview = InferResponseType<Endpoints[":kind"]["preview"]["$post"]>;
export type MaterialProduct = InferResponseType<Endpoints["products"]["$get"]>[number];
export type Links = { links: { id: string; title: string; version: number }[]; linksVersion: string };
export async function materialRequest<T>(store: string, path: string, init: RequestInit = {}): Promise<T> {
  const url = new URL(`/api/seller/materials${path}`, location.origin);
  url.searchParams.set("shop", store);
  url.searchParams.set("store", store);
  const response = await fetch(url, {
    ...init,
    headers: { ...(await import("../seller")).sellerSessionHeaders(), ...init.headers },
    cache: "no-store",
  });
  await checkResponse(response);
  return response.json();
}
