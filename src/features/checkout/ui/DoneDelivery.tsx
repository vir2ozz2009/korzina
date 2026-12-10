import type { OrderResult } from "../../../shared/contracts/checkout";
import { hasFreeDeliveryBenefit } from "../../../shared/delivery-benefit";
import { formatMinor } from "../../../shared/money";

export function DoneDelivery({ order }: { order: OrderResult }) {
  const delivery = order.fulfillment.mode === "delivery" ? order.fulfillment : undefined;
  if (!delivery || hasFreeDeliveryBenefit(order.deliveryBenefit)) return null;
  const text =
    delivery.feeMinor === null
      ? "Доставка не включена. Стоимость согласуем после заказа."
      : delivery.payee === "courier" && delivery.feeMinor > 0
        ? `Доставка ${formatMinor(delivery.feeMinor, order.currency)} — курьеру отдельно`
        : undefined;
  return text ? <p className="text-small text-muted-foreground">{text}</p> : null;
}
