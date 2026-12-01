import { useMutation } from "@tanstack/react-query";
import type { SellerOrderCommand } from "../../shared/contracts/seller-order";
import { sellerHttp } from "./http";

type OpenRefund = Extract<SellerOrderCommand, { action: "openRefund" }>;
export function useSellerRefundPreview(store: string, number: number) {
  return useMutation({
    mutationFn: async (
      input: Omit<OpenRefund, "action">,
    ): Promise<{ revision: number; amountMinor: number; cashbackMinor: number }> => {
      const url = new URL(`/api/seller/orders/${number}/refund-preview`, location.origin);
      url.searchParams.set("store", store);
      return (
        await sellerHttp(url, {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        })
      ).json();
    },
  });
}
