import {
  queryOptions,
  useIsMutating,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { buyerStorefrontOpen } from "../../app/bootstrap";
import { queryPolicy } from "../../app/query-defaults";
import type { useToast } from "../../app/shell/ToastProvider";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import type { Cart, CartCommandInput } from "../../shared/contracts/cart";
import type { PublicPromo } from "../../shared/contracts/promo";
import { checkResponse, errorKind, HttpError } from "../../shared/http-error";
import { commandHeaders, shopApi, shopKey } from "../../shared/shop-api";
import { ensureShopSession } from "../../shared/shop-session";

import { type CartCommand, cartMutationOptions, optimisticCart } from "./commands";

import { saveCartSnapshot } from "./snapshot";

const cartKey = ["shop", shopKey, "cart"] as const;
function cartQuery(enabled: boolean) {
  return queryOptions({
    queryKey: cartKey,
    ...queryPolicy.cart,
    enabled: enabled && buyerStorefrontOpen,
    queryFn: async ({ signal }) => {
      const response = await shopApi.api.cart.$get({}, { init: { signal } });
      await checkResponse(response);
      return (await import("../../shared/contracts/cart")).cartContract.parse(await response.json());
    },
  });
}

export function useCartData(notify: ReturnType<typeof useToast>, enabled: boolean) {
  const client = useQueryClient();
  const query = useQuery(cartQuery(enabled));
  const mutation = useMutation(
    cartMutationOptions(
      client,
      cartKey,
      async (input) => {
        await ensureShopSession();
        return sendCart(
          {
            variantId: input.line.variantId,
            quantity: input.quantity,
            expectedRevision: input.expectedRevision,
          },
          input.key,
        );
      },
      notify,
      onRemoved,
    ),
  );
  function onRemoved({ line, currency }: CartCommand): void {
    notify("Товар удалён", {
      label: "Вернуть",
      run: () => {
        if (client.getQueryData<Cart>(cartKey)?.lines.some((entry) => entry.variantId === line.variantId)) return;
        mutation.mutate({ line, currency, quantity: line.quantity, key: crypto.randomUUID() });
      },
    });
  }
  useEffect(() => {
    if (query.data) saveCartSnapshot(query.data);
  }, [query.data]);
  const pending = useMutationState({
    filters: { mutationKey: cartKey, status: "pending", exact: true },
    select: (item) => item.state.variables as CartCommand,
  });
  return {
    confirmedCart: query.data,
    query: { ...query, data: query.data ? optimisticCart(query.data, pending) : undefined },
    mutation,
    pendingProducts: new Map(pending.map((input) => [input.line.productId, input.line.variantId])),
  };
}

async function sendCart(input: CartCommandInput, key: string): Promise<Cart> {
  const response = await shopApi.api.cart.$post({ json: input }, { headers: commandHeaders(key) });
  await checkResponse(response);
  return (await import("../../shared/contracts/cart")).cartContract.parse(await response.json());
}

export function useAddPromoItems(notify: (value: string) => void) {
  const client = useQueryClient();
  type Request = { input: Extract<CartCommandInput, { addItems: unknown }>; key: string };
  const epochs = useRef(new WeakMap<Request, number>()).current;
  const requireSession = (epoch: number | undefined) => {
    if (epoch !== buyerSessionEpoch()) throw new HttpError(401, "Сессия изменилась. Обновите вход", "UNAUTHORIZED");
  };
  return useMutation({
    scope: { id: JSON.stringify(cartKey) },
    retry: (count, error) => count < 1 && errorKind(error) === "retry",
    mutationFn: async (request: Request) => {
      const epoch = epochs.get(request);
      requireSession(epoch);
      await ensureShopSession();
      requireSession(epoch);
      const cart = await sendCart(request.input, request.key);
      requireSession(epoch);
      return cart;
    },
    onMutate: async (request) => {
      const epoch = buyerSessionEpoch();
      epochs.set(request, epoch);
      await client.cancelQueries({ queryKey: cartKey });
      return { epoch };
    },
    onSuccess: (cart, _request, context) => {
      if (context?.epoch !== buyerSessionEpoch()) return;
      client.setQueryData<Cart>(cartKey, (previous) =>
        previous && previous.revision > cart.revision ? previous : cart,
      );
    },
    onError: (error, _request, context) => {
      if (context?.epoch !== buyerSessionEpoch()) return;
      const details = error instanceof HttpError ? error.details : undefined;
      if (details && typeof details === "object" && "cart" in details)
        client.setQueryData<Cart>(cartKey, (previous) =>
          previous && previous.revision > (details.cart as Cart).revision ? previous : (details.cart as Cart),
        );
      notify(error.message);
    },
  });
}

export type PromoCartInput = Extract<CartCommandInput, { promoAction: string }>;
export function usePromoCart() {
  const client = useQueryClient();
  return useMutation({
    scope: { id: JSON.stringify(cartKey) },
    retry: (count, error) => count < 1 && errorKind(error) === "retry",
    networkMode: "always",
    mutationFn: async ({ input, key }: { input: PromoCartInput; key: string }) => {
      await ensureShopSession();
      return sendCart(input, key);
    },
    onMutate: () => client.cancelQueries({ queryKey: cartKey }),
    onSuccess: (cart, { input }) => {
      if (input.promoAction === "compare") return;
      client.setQueryData<Cart>(cartKey, (previous) =>
        previous && previous.revision > cart.revision ? previous : cart,
      );
    },
    onError: (error) => {
      const details = error instanceof HttpError ? error.details : undefined;
      if (details && typeof details === "object" && "cart" in details)
        client.setQueryData<Cart>(cartKey, (previous) =>
          previous && previous.revision > (details.cart as Cart).revision ? previous : (details.cart as Cart),
        );
    },
  });
}

export function usePublicCartPromos(revision: number | undefined, confirmed: boolean) {
  return useQuery<PublicPromo[]>({
    queryKey: [...cartKey, "public-promotions", confirmed, revision],
    enabled: revision !== undefined,
    retry: false,
    refetchOnWindowFocus: "always",
    refetchInterval: ({ state }) => (state.data?.length ? 15_000 : false),
    queryFn: async ({ signal }) => {
      const response = await shopApi.api.cart.promotions.$get({}, { init: { signal } });
      await checkResponse(response);
      return response.json();
    },
  });
}

export function usePersonalCartOffers(revision: number | undefined) {
  return useQuery({
    queryKey: [...cartKey, "personal-offers", revision],
    enabled: revision !== undefined,
    retry: false,
    refetchOnWindowFocus: "always",
    queryFn: async ({ signal }) => {
      const response = await shopApi.api.cart["personal-offers"].$get({}, { init: { signal } });
      await checkResponse(response);
      return response.json();
    },
  });
}

export function useSelectPersonalOffer() {
  const client = useQueryClient();
  return useMutation({
    scope: { id: JSON.stringify(cartKey) },
    mutationFn: ({ id, revision }: { id: string | null; revision: number }) =>
      sendCart({ personalOfferId: id, expectedRevision: revision }, crypto.randomUUID()),
    onMutate: () => client.cancelQueries({ queryKey: cartKey }),
    onSuccess: (cart) =>
      client.setQueryData<Cart>(cartKey, (previous) =>
        previous && previous.revision > cart.revision ? previous : cart,
      ),
    onError: (error) => {
      const details = error instanceof HttpError ? error.details : undefined;
      if (details && typeof details === "object" && "cart" in details)
        client.setQueryData<Cart>(cartKey, (previous) =>
          previous && previous.revision > (details.cart as Cart).revision ? previous : (details.cart as Cart),
        );
    },
  });
}

// Commands sharing the cart scope include quantity, receiving, promotions and cashback.
export function useCartRecalculating() {
  return useIsMutating({ predicate: (mutation) => mutation.options.scope?.id === JSON.stringify(cartKey) }) > 0;
}
