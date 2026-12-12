import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import { checkResponse, HttpError } from "../../shared/http-error";
import { commandHeaders, shopApi, shopKey } from "../../shared/shop-api";
import { sellerSessionHeaders } from "../seller";

const buyer = shopApi.api["regular-orders"],
  seller = shopApi.api.seller["regular-orders"];
async function read<T>(response: Pick<Response, "ok" | "status" | "json">): Promise<T> {
  await checkResponse(response);
  return response.json();
}
const buyerKey = () => ["shop", shopKey, "regular-orders", buyerSessionEpoch()] as const;
export function useRegular(enabled = true) {
  return useQuery({
    // Quantity changes do not change the period or the subscription. Commands invalidate this cache.
    queryKey: buyerKey(),
    refetchOnWindowFocus: "always",
    enabled,
    retry: false,
    queryFn: async ({ signal }) => {
      const epoch = buyerSessionEpoch();
      const data = await read<InferResponseType<typeof buyer.$get>>(await buyer.$get({}, { init: { signal } }));
      if (epoch !== buyerSessionEpoch()) throw new HttpError(401, "Сессия изменилась");
      return data;
    },
  });
}
type BuyerCommand =
  | { action: "cart"; input: Parameters<typeof buyer.cart.$post>[0]["json"] }
  | { action: "period"; input: Parameters<typeof buyer.period.$post>[0]["json"] }
  | { action: "disable"; input: Record<string, never> };
export function useRegularCommand(onSaved?: () => void) {
  const client = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: async (command: BuyerCommand & { key: string }) => {
      const epoch = buyerSessionEpoch();
      try {
        await read(
          await buyer[command.action].$post({ json: command.input as never }, { headers: commandHeaders(command.key) }),
        );
      } catch (error) {
        if (error instanceof HttpError && error.status < 500) throw error;
        const saved = await read<{ result: unknown }>(
          await buyer.result[":action"].$post({ param: { action: command.action }, json: { key: command.key } }),
        );
        if (!saved.result) throw error;
      }
      if (epoch !== buyerSessionEpoch()) throw new HttpError(401, "Сессия изменилась");
    },
    onSuccess: async () => {
      // Close the editor before cart refresh can change its revision and unmount it.
      onSaved?.();
      await Promise.all([
        client.invalidateQueries({ queryKey: buyerKey() }),
        client.invalidateQueries({ queryKey: ["shop", shopKey, "cart"] }),
        client.invalidateQueries({ queryKey: ["shop", shopKey, "purchase-summary"] }),
      ]);
    },
  });
}
export function useRegularSeller(store: string, account: string, enabled = true) {
  return useQuery({
    queryKey: ["seller-regular", store, account],
    enabled,
    retry: false,
    queryFn: async () =>
      read<InferResponseType<typeof seller.$get>>(
        await seller.$get({ query: { store } }, { headers: sellerSessionHeaders() }),
      ),
  });
}
export function useRegularOrders(store: string, account: string) {
  return useQuery({
    queryKey: ["seller-regular-orders", store, account],
    retry: false,
    queryFn: async () =>
      read<InferResponseType<typeof seller.orders.$get>>(
        await seller.orders.$get({ query: { store } }, { headers: sellerSessionHeaders() }),
      ),
  });
}
export function useRegularForecast(store: string, account: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["seller-regular-forecast", store, account],
    enabled,
    retry: false,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      read<InferResponseType<typeof seller.forecast.$get>>(
        await seller.forecast.$get({ query: { store, cursor: pageParam } }, { headers: sellerSessionHeaders() }),
      ),
    getNextPageParam: (page) => page.next ?? undefined,
  });
}
export function useSaveRegular(store: string, account: string) {
  const client = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: async ({ input, key }: { input: Parameters<typeof seller.$post>[0]["json"]; key: string }) => {
      try {
        return await read<InferResponseType<typeof seller.$post>>(
          await seller.$post(
            { query: { store }, json: input },
            { headers: { ...sellerSessionHeaders(), ...commandHeaders(key) } },
          ),
        );
      } catch (error) {
        if (error instanceof HttpError && error.status < 500) throw error;
        const saved = await read<{ result: InferResponseType<typeof seller.$post> | null }>(
          await seller.result.$post({ query: { store }, json: { key } }, { headers: sellerSessionHeaders() }),
        );
        if (saved.result) return saved.result;
        throw error;
      }
    },
    onSuccess: async (program) => {
      client.setQueryData(
        ["seller-regular", store, account],
        (prior: InferResponseType<typeof seller.$get> | undefined) => (prior ? { ...prior, program } : prior),
      );
      await client.invalidateQueries({ queryKey: ["seller-regular-forecast", store, account] });
    },
  });
}
