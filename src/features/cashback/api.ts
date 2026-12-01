import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { bootstrap } from "../../app/bootstrap";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import type { Cart, CartCommandInput } from "../../shared/contracts/cart";
import { cartContract } from "../../shared/contracts/cart";
import { cashbackBalance } from "../../shared/contracts/cashback";
import { checkResponse, errorKind, HttpError } from "../../shared/http-error";
import { commandHeaders, shopApi, shopKey } from "../../shared/shop-api";
import { ensureShopSession } from "../../shared/shop-session";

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
      const balance = cashbackBalance.parse(await response.json());
      signal.throwIfAborted();
      requireBuyerSession(epoch);
      return balance;
    },
    getNextPageParam: (last) => last.cursor ?? undefined,
    retry: false,
  });
}

type CashbackInput = Extract<CartCommandInput, { cashback: unknown } | { cashbackCompare: unknown }>;
type CashbackRequest = { input: CashbackInput; key: string };
const requestEpochs = new WeakMap<CashbackRequest, number>();
function requireBuyerSession(epoch: number | undefined) {
  if (epoch !== buyerSessionEpoch()) throw new HttpError(401, "Сессия изменилась. Обновите вход", "UNAUTHORIZED");
}
export function useCashbackCart() {
  const client = useQueryClient();
  const cartKey = ["shop", shopKey, "cart"];
  return useMutation({
    scope: { id: JSON.stringify(cartKey) },
    networkMode: "always",
    retry: (count, error) => count < 1 && errorKind(error) === "retry",
    mutationFn: async (request: CashbackRequest) => {
      const epoch = requestEpochs.get(request);
      try {
        requireBuyerSession(epoch);
        await ensureShopSession();
        requireBuyerSession(epoch);
        const { input, key } = request;
        const response = await shopApi.api.cart.$post({ json: input }, { headers: commandHeaders(key) });
        requireBuyerSession(epoch);
        await checkResponse(response);
        const cart = cartContract.parse(await response.json());
        requireBuyerSession(epoch);
        return cart;
      } catch (error) {
        requireBuyerSession(epoch);
        throw error;
      }
    },
    onMutate: async (request) => {
      const epoch = buyerSessionEpoch();
      requestEpochs.set(request, epoch);
      await client.cancelQueries({ queryKey: cartKey });
      return { epoch };
    },
    onSuccess: (cart, { input }, context) => {
      if (context?.epoch !== buyerSessionEpoch()) return;
      if ("cashbackCompare" in input) return;
      client.setQueryData<Cart>(cartKey, (previous) =>
        previous && previous.revision > cart.revision ? previous : cart,
      );
      void client.invalidateQueries({ queryKey: ["shop", shopKey, "purchase-summary"] });
    },
    onError: (error, _request, context) => {
      if (context?.epoch !== buyerSessionEpoch()) return;
      if (errorKind(error) === "access") {
        client.removeQueries({ queryKey: ["shop", shopKey, "cashback"] });
        void client.invalidateQueries({ queryKey: ["shop", shopKey, "contact"] });
        void client.invalidateQueries({ queryKey: cartKey });
      }
      const details = error instanceof HttpError ? error.details : undefined;
      if (details && typeof details === "object" && "cart" in details)
        client.setQueryData<Cart>(cartKey, cartContract.parse(details.cart));
    },
  });
}
