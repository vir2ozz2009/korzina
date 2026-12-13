import { MapPin, Store } from "lucide-react";
import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import { deliveryBenefitLabel } from "../../../shared/delivery-benefit";
import { formatMinor } from "../../../shared/money";

export function OrderReceiving({ order }: { order: BuyerOrder }) {
  const delivery = order.fulfillment.mode === "delivery" ? order.fulfillment : undefined;
  const address =
    order.receiving.mode === "delivery"
      ? [order.receiving.address, order.receiving.apartment && `кв. ${order.receiving.apartment}`]
          .filter(Boolean)
          .join(", ")
      : order.fulfillment.mode === "pickup"
        ? order.fulfillment.pickup.address
        : "";
  const benefit = order.stage !== "cancelled" && deliveryBenefitLabel(order.deliveryBenefit);
  const fee = delivery?.payee === "courier" ? delivery.feeMinor : order.deliveryMinor;
  const detail =
    benefit ||
    (delivery && (delivery.feeMinor === null || delivery.unverified)
      ? "Доставка · Согласуем отдельно"
      : delivery && (delivery.tariff || fee)
        ? `Доставка · ${fee ? formatMinor(fee, order.currency) : "Бесплатно"}`
        : undefined);
  return (
    <>
      <div className="receiving-row">
        {order.receiving.mode === "pickup" ? <Store size={22} /> : <MapPin size={22} />}
        <span>
          {order.receiving.mode === "pickup" ? "Самовывоз" : detail || "Доставка"}
          {address && ` · ${address}`}
        </span>
      </div>
      {delivery?.payee === "courier" && <p className="courier-payment">Оплата курьеру</p>}
    </>
  );
}
