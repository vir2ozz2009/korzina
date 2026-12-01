import { queryOptions, useQuery } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";
import type { api } from "../../shared/api";
import type { CashbackProgram, CashbackSelection, CashbackTerms } from "../../shared/contracts/cashback";
import { checkResponse } from "../../shared/http-error";
import { commandHeaders } from "../../shared/shop-api";
import { sellerSessionHeaders } from "../seller";

export type ProgramCommand = Parameters<typeof api.api.seller.cashback.$post>[0]["json"];
export type SellerExample = InferResponseType<typeof api.api.seller.cashback.example.$post>;
export async function sellerCashbackRequest<T>(
  store: string,
  path = "",
  body?: unknown,
  key?: string,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`/api/seller/cashback${path}?${new URLSearchParams({ store })}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...sellerSessionHeaders(),
      ...(body !== undefined && { "Content-Type": "application/json", ...commandHeaders(key) }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  await checkResponse(response);
  return response.json() as Promise<T>;
}
export const sellerCashbackKey = (store: string, account: string) => ["seller-cashback", store, account] as const;
export const sellerCashbackQuery = (store: string, account: string) =>
  queryOptions({
    queryKey: sellerCashbackKey(store, account),
    queryFn: ({ signal }) => sellerCashbackRequest<CashbackProgram>(store, "", undefined, undefined, signal),
    retry: false,
  });
export function useSellerCashback(store: string, account: string) {
  return useQuery(sellerCashbackQuery(store, account));
}
export function requestSellerExample(
  store: string,
  terms: CashbackTerms,
  availableMinor: number,
  selection: CashbackSelection,
  lines?: { variantId: string; quantity: number }[],
  signal?: AbortSignal,
) {
  return sellerCashbackRequest<SellerExample>(
    store,
    "/example",
    { terms, availableMinor, selection, lines },
    undefined,
    signal,
  );
}
export async function saveSellerProgram(store: string, input: ProgramCommand, key: string) {
  return sellerCashbackRequest<CashbackProgram>(store, "", input, key);
}
export function useSellerExample(
  store: string,
  terms: CashbackTerms,
  availableMinor: number,
  selection: CashbackSelection,
  lines?: { variantId: string; quantity: number }[],
) {
  return useQuery({
    queryKey: ["seller-cashback-example", store, terms, availableMinor, selection, lines],
    queryFn: ({ signal }) => requestSellerExample(store, terms, availableMinor, selection, lines, signal),
    retry: false,
  });
}
