import { bootstrap } from "../app/bootstrap";
import { buyerStorefrontHeaders } from "../app/cabinet-storefront";
import { checkResponse } from "./http-error";
import { sellerSessionHeaders } from "./seller-session";
import { commandHeaders } from "./shop-api";

export async function orderRequest(path: string, store?: string, init: RequestInit = {}) {
  const url = new URL(`/api/${store ? "seller/" : ""}${path}`, location.origin);
  const shop = bootstrap?.slug ?? new URLSearchParams(location.search).get("shop");
  if (store) url.searchParams.set("store", store);
  else if (shop) url.searchParams.set("shop", shop);
  const headers = new Headers(init.headers);
  for (const [key, value] of Object.entries(store ? sellerSessionHeaders() : buyerStorefrontHeaders()))
    headers.set(key, value);
  const response = await fetch(url, { ...init, headers, cache: "no-store" });
  await checkResponse(response);
  return response;
}
export function orderPost(path: string, body: object, store?: string, key?: string) {
  return orderRequest(path, store, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...commandHeaders(key) },
  });
}
