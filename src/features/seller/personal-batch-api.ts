import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { PersonalOfferInput } from "../../shared/contracts/personal-offer";
import { commandHeaders } from "../../shared/shop-api";
import { sellerCustomerUrl } from "./customer-api";
import { sellerHttp } from "./http";

export type BatchResult = {
  id: string;
  offer: Omit<PersonalOfferInput, "recipientId">;
  currency: string;
  issued: number;
  failed: number;
  pending: number;
  total: number;
  errors: { recipientId: string; error: string }[];
};
export type BatchSelection =
  | { type: "ids"; ids: string[] }
  | { type: "all"; inactiveDays: number | null; query: string; revision: string; filterDate: string };
export function useIssuePersonalBatch(store: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      selection,
      offer,
      key,
    }: {
      selection: BatchSelection;
      offer: Omit<PersonalOfferInput, "recipientId">;
      key: string;
    }): Promise<BatchResult> => {
      const post = async (path: string, body: unknown, commandKey: string): Promise<BatchResult> =>
        (
          await sellerHttp(sellerCustomerUrl(store, path), {
            method: "POST",
            headers: { "Content-Type": "application/json", ...commandHeaders(commandKey) },
            body: JSON.stringify(body),
          })
        ).json();
      let result = await post("personal-offers/batches", { selection, offer }, key);
      while (result.pending > 0)
        result = await post(`personal-offers/batches/${encodeURIComponent(result.id)}/run`, {}, crypto.randomUUID());
      return result;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["seller-personal-offers", store] }),
  });
}
export function useRetryPersonalBatch(store: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, key }: { id: string; key: string }): Promise<BatchResult> => {
      const post = async (path: string, commandKey: string): Promise<BatchResult> =>
        (
          await sellerHttp(sellerCustomerUrl(store, path), {
            method: "POST",
            headers: { ...commandHeaders(commandKey) },
          })
        ).json();
      let result = await post(`personal-offers/batches/${encodeURIComponent(id)}/retry`, key);
      while (result.pending > 0)
        result = await post(`personal-offers/batches/${encodeURIComponent(id)}/run`, crypto.randomUUID());
      return result;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["seller-personal-offers", store] }),
  });
}
type RevokeResult = {
  id: string;
  revoked: number;
  failed: number;
  pending: number;
  errors: { offerId: string; error: string }[];
};
export function useRevokePersonalBatch(store: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      batchId,
      operationId,
      key,
    }: {
      batchId: string;
      operationId?: string;
      key: string;
    }): Promise<RevokeResult> => {
      const post = async (path: string, commandKey: string): Promise<RevokeResult> =>
        (
          await sellerHttp(sellerCustomerUrl(store, path), { method: "POST", headers: commandHeaders(commandKey) })
        ).json();
      let result = operationId
        ? await post(`personal-offers/batch-revocations/${encodeURIComponent(operationId)}/retry`, key)
        : await post(`personal-offers/batches/${encodeURIComponent(batchId)}/revoke`, key);
      while (result.pending > 0)
        result = await post(
          `personal-offers/batch-revocations/${encodeURIComponent(result.id)}/run`,
          crypto.randomUUID(),
        );
      return result;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["seller-personal-offers", store] }),
  });
}
