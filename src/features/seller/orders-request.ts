import { sellerHttp } from "./http";
export const sellerOrdersKey = (store: string) => ["seller-orders", store] as const;
export async function sellerOrdersRequest(
  store: string,
  path: string,
  params: Record<string, unknown> = {},
  init: RequestInit = {},
) {
  const url = new URL(`/api/seller/orders${path}`, location.origin);
  url.searchParams.set("store", store);
  for (const [key, value] of Object.entries(params))
    if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
  return sellerHttp(url, { ...init, cache: "no-store" });
}
