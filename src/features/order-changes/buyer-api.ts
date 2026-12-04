import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import {
  type CompositionAttempt,
  readCompositionAttempt,
  storeCompositionAttempt,
} from "../../shared/composition-attempt";
import type { BuyerOrder } from "../../shared/contracts/buyer-order";
import type { BuyerCompositionEdits, BuyerCompositionQuote } from "../../shared/contracts/order-changes";
import { errorKind } from "../../shared/http-error";
import { buyerChangeOrdersKey, orderPost } from "./api";

export function useBuyerCompositionQuote(number: number, input: BuyerCompositionEdits, enabled: boolean) {
  return useQuery({
    queryKey: [...buyerChangeOrdersKey, "composition-quote", number, input],
    enabled: enabled && input.edits.length > 0,
    retry: false,
    staleTime: 0,
    queryFn: async (): Promise<BuyerCompositionQuote> => (await orderPost(`orders/${number}/edit/quote`, input)).json(),
  });
}
export function useSaveBuyerComposition(number: number) {
  const client = useQueryClient();
  const attempt = useRef<CompositionAttempt | undefined>(readCompositionAttempt(number));
  const epoch = useRef(buyerSessionEpoch());
  const mutation = useMutation({
    retry: false,
    mutationFn: async (body?: CompositionAttempt["body"]): Promise<BuyerOrder> => {
      if (epoch.current !== buyerSessionEpoch()) throw new Error("Войдите в магазин");
      attempt.current ??= body ? { body, key: crypto.randomUUID(), startedAt: Date.now() } : undefined;
      const sent = attempt.current;
      if (!sent) throw new Error("Заказ изменился");
      storeCompositionAttempt(number, sent);
      try {
        const result = (await (
          await orderPost(`orders/${number}/edit`, sent.body, undefined, sent.key)
        ).json()) as BuyerOrder;
        if (epoch.current !== buyerSessionEpoch()) throw new Error("Войдите в магазин");
        attempt.current = undefined;
        storeCompositionAttempt(number);
        client.setQueryData([...buyerChangeOrdersKey, "detail", number], result);
        void client.invalidateQueries({ queryKey: buyerChangeOrdersKey });
        void client.invalidateQueries({ queryKey: ["shop"] });
        return result;
      } catch (error) {
        if (errorKind(error) !== "retry") {
          attempt.current = undefined;
          storeCompositionAttempt(number);
        }
        throw error;
      }
    },
  });
  return { ...mutation, unknown: !!attempt.current };
}
