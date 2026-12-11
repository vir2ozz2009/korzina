import { apiForShop } from "../../shared/api";
import type { BroadcastInput, BroadcastState } from "../../shared/contracts/broadcasts";
import { checkResponse } from "../../shared/http-error";
import { commandHeaders } from "../../shared/shop-api";
import { sellerSessionHeaders } from "../seller";

export type BroadcastProduct = {
  id: string;
  name: string;
  detail: string;
  image: import("../../shared/contracts/catalog").CatalogImage | null;
};
export async function broadcastRequest<T>(
  store: string,
  path = "",
  body?: unknown,
  key?: string,
  signal?: AbortSignal,
): Promise<T> {
  const url = apiForShop(store, true).api.seller.broadcasts.$url();
  url.pathname += path.split("?")[0];
  for (const [name, value] of new URLSearchParams(path.split("?")[1])) url.searchParams.set(name, value);
  url.searchParams.set("store", store);
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    signal,
    headers: {
      ...sellerSessionHeaders(),
      ...(key && commandHeaders(key)),
      ...(body !== undefined && { "Content-Type": "application/json", ...commandHeaders(key) }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  await checkResponse(response);
  return response.json() as Promise<T>;
}
export const readBroadcasts = (store: string, signal?: AbortSignal, key?: string) =>
  broadcastRequest<BroadcastState>(store, "", undefined, key, signal);
export const sendBroadcast = (store: string, input: BroadcastInput, key: string, test = false) =>
  broadcastRequest<{ id?: string; ok?: boolean }>(store, test ? "/test" : "", input, key);
