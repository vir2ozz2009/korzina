import type { OrderStage } from "../../../../shared/contracts/buyer-order";
import type { TopUpConfirmation } from "../../../../shared/contracts/order-refund";
import type { SellerOrderCommand } from "../../../../shared/contracts/seller-order";

export type Handoff = "handOver" | "markPickedUp" | "complete";
export type OrderAction = SellerOrderCommand["action"];
export function mainAction(stage: OrderStage, delivery: boolean) {
  switch (stage) {
    case "placed":
      return { action: "accept", label: "Принять" } as const;
    case "accepted":
      return { action: "markReady", label: "Сборка завершена" } as const;
    case "ready":
      return delivery
        ? ({ action: "handOver", label: "Передать курьеру" } as const)
        : ({ action: "markPickedUp", label: "Выдать заказ" } as const);
    case "handed":
      return { action: "complete", label: "Доставлен" } as const;
    default:
      return undefined;
  }
}

export function rollbackStage(stage: OrderStage, delivery: boolean): OrderStage | undefined {
  switch (stage) {
    case "accepted":
      return "placed";
    case "ready":
      return "accepted";
    case "handed":
      return "ready";
    case "completed":
      return delivery ? "handed" : "ready";
    default:
      return undefined;
  }
}
export function isHandoff(action: OrderAction): action is Handoff {
  return action === "handOver" || action === "markPickedUp" || action === "complete";
}

/** Неоплаченный заказ к отмене/отменённый: деньги не получены, денежного возврата нет (cashback §2 «Заказ · отмена»). */
export function noMoneyRefund(order: {
  totalMinor: number;
  paymentStatus: string;
  returnedMinor?: number;
  topUp?: TopUpConfirmation;
  balance: { paidMinor: number; refundMinor: number };
}) {
  return (
    order.totalMinor > 0 &&
    order.balance.paidMinor === 0 &&
    order.balance.refundMinor === 0 &&
    !order.returnedMinor &&
    order.topUp?.status !== "pending_review" &&
    order.paymentStatus !== "pending_review" &&
    order.paymentStatus !== "confirmed"
  );
}
