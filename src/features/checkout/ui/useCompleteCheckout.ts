import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { OrderResult } from "../../../shared/contracts/checkout";
import { shopKey } from "../../../shared/shop-api";
import { rememberBuyer } from "../../../shared/shop-session";
import { orderKeys } from "../../orders";
import { markDoneAnimation, storeAttempt, storeOrderNumber } from "../session";

export function useCompleteCheckout() {
  const client = useQueryClient();
  const navigate = useNavigate();
  return (order: OrderResult, animate: boolean) => {
    rememberBuyer(true);
    void client.invalidateQueries({ queryKey: orderKeys });
    void client.invalidateQueries({ queryKey: ["shop", shopKey, "regular-orders"] });
    client.setQueryData(["shop", shopKey, "order", order.number], order);
    storeOrderNumber(order.number);
    if (animate) markDoneAnimation(order.number);
    storeAttempt();
    void client.invalidateQueries({ queryKey: ["shop", shopKey, "cart"] });
    void client.invalidateQueries({ queryKey: ["shop", shopKey, "receiving"] });
    void client.invalidateQueries({ queryKey: ["shop", shopKey, "purchase-summary"] });
    // Replace the payment entry with the store so the browser's Back cannot
    // return to payment for this order. The success entry is then pushed.
    void navigate({ to: "/", search: (previous) => ({ shop: previous.shop }), replace: true }).then(() =>
      navigate({
        to: "/checkout/done",
        search: (previous) => ({ shop: previous.shop, order: order.number }),
      }),
    );
  };
}
