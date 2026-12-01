import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { bootstrap } from "../../app/bootstrap";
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
      const response = await shopApi.api.cashback.$get(
        { query: pageParam ? { cursor: pageParam } : {} },
        { init: { signal } },
      );
      await checkResponse(response);
      return cashbackBalance.parse(await response.json());
    },
    getNextPageParam: (last) => last.cursor ?? undefined,
    retry: false,
  });
}

type CashbackInput = Extract<CartCommandInput, { cashback: unknown } | { cashbackCompare: unknown }>;
export function useCashbackCart() {
  const client = useQueryClient();
  const cartKey = ["shop", shopKey, "cart"];
  return useMutation({
    scope: { id: JSON.stringify(cartKey) },
    networkMode: "always",
    retry: (count, error) => count < 1 && errorKind(error) === "retry",
    mutationFn: async ({ input, key }: { input: CashbackInput; key: string }) => {
      await ensureShopSession();
      const response = await shopApi.api.cart.$post({ json: input }, { headers: commandHeaders(key) });
      await checkResponse(response);
      return cartContract.parse(await response.json());
    },
    onMutate: () => client.cancelQueries({ queryKey: cartKey }),
    onSuccess: (cart, { input }) => {
      if ("cashbackCompare" in input) return;
      client.setQueryData<Cart>(cartKey, (previous) =>
        previous && previous.revision > cart.revision ? previous : cart,
      );
      void client.invalidateQueries({ queryKey: ["shop", shopKey, "purchase-summary"] });
    },
    onError: (error) => {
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
