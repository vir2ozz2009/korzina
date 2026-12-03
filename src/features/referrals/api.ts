import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";
import { bootstrap } from "../../app/bootstrap";
import { buyerStorefrontHeaders } from "../../app/cabinet-storefront";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import { checkResponse, HttpError } from "../../shared/http-error";
import { commandHeaders, shopApi, shopKey } from "../../shared/shop-api";
import { sellerSessionHeaders } from "../seller";

const backoff = new Map<string, number>();
const referralFetch: typeof fetch = async (input, init) => {
  const target = new URL(String(input), location.origin);
  if (bootstrap && !target.searchParams.has("shop")) target.searchParams.set("shop", bootstrap.slug);
  const url = target.href,
    until = backoff.get(url) ?? 0;
  if (until > Date.now()) throw new HttpError(429, "Слишком много запросов. Повторите позже");
  for (const [key, time] of backoff) if (time <= Date.now()) backoff.delete(key);
  const headers = new Headers(init?.headers);
  if (!target.pathname.startsWith("/api/seller/"))
    for (const [name, value] of Object.entries(buyerStorefrontHeaders())) headers.set(name, value);
  const response = await fetch(target, { ...init, headers });
  if (response.status === 429) {
    const raw = response.headers.get("Retry-After") ?? "1",
      seconds = Number(raw);
    backoff.set(
      url,
      Number.isFinite(seconds) ? Date.now() + Math.max(1, seconds) * 1000 : Date.parse(raw) || Date.now() + 1000,
    );
  }
  return response;
};
const buyer = shopApi.api.referrals;
const seller = shopApi.api.seller.referrals;
export type BuyerPage = InferResponseType<typeof buyer.$get>;
export type SellerPage = InferResponseType<typeof seller.$get>;
export type Terms = InferResponseType<(typeof buyer.terms)[":token"]["$get"]>;
export type ProgramInput = Parameters<typeof seller.$post>[0]["json"];
export type AcceptInput = Parameters<typeof buyer.accept.$post>[0]["json"];
async function read<T>(response: Pick<Response, "ok" | "status" | "json">): Promise<T> {
  await checkResponse(response);
  return response.json();
}
export function useReferrals(confirmed: boolean) {
  return useInfiniteQuery({
    queryKey: ["shop", shopKey, "referrals", buyerSessionEpoch()],
    enabled: confirmed,
    retry: false,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) => {
      const epoch = buyerSessionEpoch();
      const data = await read<BuyerPage>(
        await buyer.$get({ query: { cursor: pageParam } }, { fetch: referralFetch, init: { signal } }),
      );
      if (epoch !== buyerSessionEpoch()) throw new HttpError(401, "Сессия изменилась");
      return data;
    },
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
}
export function useInvitation(token: string) {
  return useQuery({
    queryKey: ["shop", shopKey, "referral-terms", token],
    retry: false,
    queryFn: async ({ signal }) =>
      read<Terms>(await buyer.terms[":token"].$get({ param: { token } }, { fetch: referralFetch, init: { signal } })),
  });
}
export function useSellerReferrals(store: string, account: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["seller-referrals", store, account],
    enabled,
    retry: false,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) =>
      read<SellerPage>(
        await seller.$get(
          { query: { store, cursor: pageParam } },
          { fetch: referralFetch, headers: sellerSessionHeaders(), init: { signal } },
        ),
      ),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
}
export async function saveProgram(store: string, input: ProgramInput, key: string) {
  return read<SellerPage["program"]>(
    await seller.$post(
      { query: { store }, json: input },
      { fetch: referralFetch, headers: { ...sellerSessionHeaders(), ...commandHeaders(key) } },
    ),
  );
}
export async function programResult(store: string, key: string) {
  return read<{ result: SellerPage["program"] | null }>(
    await seller.result.$post(
      { query: { store }, json: { key } },
      { fetch: referralFetch, headers: sellerSessionHeaders() },
    ),
  );
}
export async function acceptInvitation(input: AcceptInput, key: string) {
  const epoch = buyerSessionEpoch();
  const data = await read<{ id: string; discountMinor: number }>(
    await buyer.accept.$post({ json: input }, { fetch: referralFetch, headers: commandHeaders(key) }),
  );
  if (epoch !== buyerSessionEpoch()) throw new HttpError(401, "Сессия изменилась");
  return data;
}
export async function invitationResult(key: string) {
  const epoch = buyerSessionEpoch();
  const result = await read<{ result: { id: string; discountMinor: number } | null }>(
    await buyer.result.$post({ json: { key } }, { fetch: referralFetch }),
  );
  if (epoch !== buyerSessionEpoch()) throw new HttpError(401, "Сессия изменилась");
  return result;
}
