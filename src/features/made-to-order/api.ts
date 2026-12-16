import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import type { ApplicationHistory, ApplicationSummary, RestockState } from "../../shared/contracts/made-to-order";
import { HttpError } from "../../shared/http-error";
import { orderPost, orderRequest } from "../../shared/order-http";
import { sellerSessionEpoch } from "../../shared/seller-session";
import { shopKey } from "../../shared/shop-api";
import { ensureShopSession } from "../../shared/shop-session";
import { buyerChatKey, sellerChatKey } from "../order-changes";

const applicationKey = (store?: string) => (store ? ["seller-applications", store] : ["shop", shopKey, "applications"]);
export const restockKey = ["shop", shopKey, "restock"];
async function contextResult<T>(request: () => Promise<Response>, store?: string): Promise<T> {
  const epoch = buyerSessionEpoch(),
    sellerEpoch = store ? sellerSessionEpoch() : 0;
  const response = await request();
  const body = (await response.json()) as T;
  if ((store && sellerEpoch !== sellerSessionEpoch()) || (!store && epoch !== buyerSessionEpoch()))
    throw new HttpError(401, "Сессия изменилась. Обновите вход", "UNAUTHORIZED");
  return body;
}
export function useApplications(store?: string, filter = "all") {
  return useInfiniteQuery({
    queryKey: [...applicationKey(store), "list", filter],
    initialPageParam: undefined as string | undefined,
    retry: false,
    queryFn: ({ pageParam, signal }) =>
      contextResult<{ items: ApplicationSummary[]; count: number; unread: number; cursor?: string }>(
        () =>
          orderRequest(`applications?open=1&filter=${filter}${pageParam ? `&cursor=${pageParam}` : ""}`, store, {
            signal,
          }),
        store,
      ),
    getNextPageParam: (page) => page.cursor,
  });
}
export function useApplicationHistory(id: string, store?: string) {
  return useInfiniteQuery({
    queryKey: [...applicationKey(store), "history", id],
    initialPageParam: undefined as number | undefined,
    retry: false,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    queryFn: ({ pageParam, signal }) =>
      contextResult<ApplicationHistory>(
        () => orderRequest(`applications/${id}${pageParam ? `?before=${pageParam}` : ""}`, store, { signal }),
        store,
      ),
    getNextPageParam: (page) => page.cursor,
  });
}
export function useApplicationCommand<T extends object, R>(path: string, store?: string) {
  const client = useQueryClient(),
    attempt = useRef<{ body: string; key: string }>(undefined);
  return useMutation({
    retry: false,
    mutationFn: async (input: T & { commandKey?: string }) => {
      const { commandKey, ...body } = input;
      const serialized = JSON.stringify(body);
      if (attempt.current?.body !== serialized) attempt.current = { body: serialized, key: crypto.randomUUID() };
      return contextResult<R>(() => orderPost(path, body, store, commandKey ?? attempt.current?.key), store);
    },
    onSuccess: () => {
      attempt.current = undefined;
      void client.invalidateQueries({ queryKey: applicationKey(store) });
      const chatKey = store ? sellerChatKey(store) : buyerChatKey;
      void client.invalidateQueries({ queryKey: [...chatKey, "list"] });
      void client.invalidateQueries({ queryKey: [...chatKey, "badge"] });
      if (!store) void client.invalidateQueries({ queryKey: ["shop", shopKey, "profile"] });
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: applicationKey(store) });
    },
  });
}
export async function existingApplication(productId: string) {
  const data = await contextResult<{ items: ApplicationSummary[] }>(() =>
    orderRequest(`applications?product=${encodeURIComponent(productId)}`),
  );
  return data.items[0]?.id;
}
export async function restockRead(ids: string[], signal: AbortSignal) {
  await ensureShopSession();
  return contextResult<{ items: RestockState[]; telegramAvailable: boolean; kind?: "guest" | "telegram" }>(() =>
    orderRequest(`restock?ids=${encodeURIComponent(ids.join(","))}`, undefined, { signal }),
  );
}
export function useRestockCommand() {
  const client = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: ({ state, selected, key }: { state: RestockState; selected: boolean; key: string }) =>
      contextResult<RestockState>(() =>
        orderPost(
          "restock",
          { variantId: state.variantId, wave: state.wave, expectedRevision: state.revision, selected },
          undefined,
          key,
        ),
      ),
    onSettled: () => void client.invalidateQueries({ queryKey: restockKey }),
  });
}

export function useApplicationMessage(id: string, store?: string) {
  const client = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: ({ body, command }: { body: import("../../shared/contracts/order-chat").ChatSend; command: string }) =>
      contextResult<{ id: number }>(() => orderPost(`applications/${id}`, body, store, command), store),
    onSuccess: () => void client.invalidateQueries({ queryKey: applicationKey(store) }),
  });
}

export function useDraftPhoto(id: string) {
  return useQuery({
    queryKey: [...applicationKey(), "draft-photo", id],
    retry: false,
    queryFn: async ({ signal }) => {
      const epoch = buyerSessionEpoch();
      const { url } = (await (
        await orderRequest(`media/${encodeURIComponent(id)}/link`, undefined, { signal })
      ).json()) as { url: string };
      const parsed = new URL(url),
        path = parsed.pathname.replace(/^\/api\//u, "") + parsed.search;
      const blob = await (await orderRequest(path, undefined, { signal })).blob();
      if (epoch !== buyerSessionEpoch()) throw new HttpError(401, "Сессия изменилась", "UNAUTHORIZED");
      return blob;
    },
  });
}
