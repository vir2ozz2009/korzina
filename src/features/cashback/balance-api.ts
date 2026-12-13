import { useInfiniteQuery } from "@tanstack/react-query";
import { bootstrap } from "../../app/bootstrap";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import { checkResponse, HttpError } from "../../shared/http-error";
import { shopApi, shopKey } from "../../shared/shop-api";

function requireBuyerSession(epoch: number) {
  if (epoch !== buyerSessionEpoch()) throw new HttpError(401, "Сессия изменилась");
}
export function useCashbackBalance(enabled = true) {
  return useInfiniteQuery({
    queryKey: ["shop", shopKey, "cashback"],
    enabled: enabled && !!bootstrap?.features.cashback,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) => {
      const epoch = buyerSessionEpoch();
      const response = await shopApi.api.cashback.$get(
        { query: pageParam ? { cursor: pageParam } : {} },
        { init: { signal } },
      );
      await checkResponse(response);
      const { cashbackBalance } = await import("../../shared/contracts/cashback");
      const balance = cashbackBalance.parse(await response.json());
      signal.throwIfAborted();
      requireBuyerSession(epoch);
      return balance;
    },
    getNextPageParam: (last) => last.cursor ?? undefined,
    retry: false,
  });
}

export function usePendingCashback(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["shop", shopKey, "cashback", "pending"],
    enabled,
    initialPageParam: undefined as string | undefined,
    retry: false,
    queryFn: async ({ pageParam, signal }) => {
      const epoch = buyerSessionEpoch();
      const response = await shopApi.api.cashback.pending.$get(
        { query: pageParam ? { cursor: pageParam } : {} },
        { init: { signal } },
      );
      await checkResponse(response);
      const result = await response.json();
      signal.throwIfAborted();
      requireBuyerSession(epoch);
      return result;
    },
    getNextPageParam: (page) => page.cursor,
  });
}
