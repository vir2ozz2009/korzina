import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import type { SellerOrder } from "../../../../shared/contracts/seller-order";
import { HttpError } from "../../../../shared/http-error";
import { EmptyState } from "../../../../ui/EmptyState";
import { useSellerOrder } from "../../orders-api";
import { PaymentOrder } from "./PaymentOrder";
export function OrderQuery({
  store,
  number,
  render,
}: {
  store: string;
  number: number;
  render: (order: SellerOrder) => ReactNode;
}) {
  const query = useSellerOrder(store, number),
    navigate = useNavigate();
  if (!Number.isSafeInteger(number) || number < 1 || (query.error instanceof HttpError && query.error.status === 404))
    return (
      <EmptyState
        title="Заказ недоступен"
        action="К заказам"
        onAction={() => void navigate({ to: "/seller/orders", search: (previous) => ({ shop: previous.shop, store }) })}
      />
    );
  return (
    <QueryBoundary query={query} template="order">
      {(order) => (order.paymentOnly ? <PaymentOrder store={store} order={order} /> : render(order))}
    </QueryBoundary>
  );
}
