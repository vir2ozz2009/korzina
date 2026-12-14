import { useState } from "react";
import type { SellerOrder } from "../../../../shared/contracts/seller-order";
import { Button } from "../../../../ui/Button";
import { Sheet } from "../../../../ui/Sheet";
import type { OrderAction } from "./order-actions";

const labels = {
  confirmTransfer: "Проверить перевод",
  recordPayment: "Записать оплату",
  correctPayment: "Исправить оплату",
  waiveDue: "Списать долг",
  markRefundReturned: "Вернул",
  openRefund: "Открыть возврат",
  returnCashback: "Вернуть кэшбэк",
} as const;
type MoneyAction = keyof typeof labels;

export function moneyActions(
  order: Pick<
    SellerOrder,
    | "stage"
    | "paymentStatus"
    | "topUp"
    | "totalMinor"
    | "receipts"
    | "permissions"
    | "balance"
    | "availableRefundMinor"
    | "cashbackReturnUnits"
  >,
): { action: MoneyAction; label: string }[] {
  if (!order.permissions.payments) return [];
  const { balance } = order;
  const receipt = order.receipts.length > 0;
  const review = receipt && (order.paymentStatus === "pending_review" || order.topUp?.status === "pending_review");
  const record = order.totalMinor > 0 || balance.paidMinor > 0;
  const available: MoneyAction[] = [
    ...(review ? ["confirmTransfer" as const] : []),
    ...(balance.refundMinor > 0 ? ["markRefundReturned" as const] : []),
    ...(record && (balance.debtMinor > 0 || balance.outstandingMinor > 0 || order.paymentStatus !== "confirmed")
      ? ["recordPayment" as const]
      : []),
    ...(balance.latestPayment ? ["correctPayment" as const] : []),
    ...(order.availableRefundMinor ? ["openRefund" as const] : []),
    ...(order.stage === "completed" && order.cashbackReturnUnits?.length ? ["returnCashback" as const] : []),
    ...(receipt && !review ? ["confirmTransfer" as const] : []),
    ...(record ? ["recordPayment" as const] : []),
    ...(balance.debtMinor > 0 ? ["waiveDue" as const] : []),
  ];
  return [...new Set(available)].map((action) => ({
    action,
    label: action === "confirmTransfer" && !review ? "Просмотр чеков" : labels[action],
  }));
}

export function OrderMoneyActions({
  order,
  pending,
  action,
}: {
  order: SellerOrder;
  pending: boolean;
  action: (action: OrderAction) => void;
}) {
  const [menu, setMenu] = useState(false);
  const [main, ...rest] = moneyActions(order);
  if (!main) return null;
  return (
    <>
      <div className="r6-money-buttons">
        <Button variant="soft" disabled={pending} onClick={() => action(main.action)}>
          {main.label}
        </Button>
        {rest.length > 0 && (
          <Button variant="secondary" disabled={pending} onClick={() => setMenu(true)}>
            Ещё
          </Button>
        )}
      </div>
      {menu && (
        <Sheet open title="Деньги" onOpenChange={setMenu}>
          {rest.map((item) => (
            <Button
              key={item.action}
              full
              variant="secondary"
              disabled={pending}
              onClick={() => {
                setMenu(false);
                action(item.action);
              }}
            >
              {item.label}
            </Button>
          ))}
        </Sheet>
      )}
    </>
  );
}
