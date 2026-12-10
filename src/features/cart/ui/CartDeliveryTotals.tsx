import type { Cart } from "../../../shared/contracts/cart";
import type { ReceivingAvailability } from "../../../shared/contracts/receiving";
import { deliveryBenefitLabel, hasFreeDeliveryBenefit } from "../../../shared/delivery-benefit";
import { formatMinor } from "../../../shared/money";
import { Divider } from "../../../ui/Divider";

export function CartDeliveryTotals({
  cart,
  currency,
  method,
  shipping,
  total,
  sellerPreview,
}: {
  cart: Cart;
  sellerPreview?: boolean;
  currency: string;
  method?: "delivery" | "pickup" | null;
  shipping: ReceivingAvailability | null;
  total?: { deliveryMinor: number | null; totalMinor: number };
}) {
  const delivery = shipping?.mode === "delivery" && shipping.available ? shipping : undefined;
  const benefit = hasFreeDeliveryBenefit(cart.delivery?.benefit);
  const fee = delivery?.payee === "courier" ? delivery.feeMinor : total ? total.deliveryMinor : delivery?.feeMinor;
  const free =
    benefit ||
    delivery?.tariff === "free" ||
    (!delivery?.unverified && delivery?.feeMinor !== null && (fee === 0 || cart.delivery?.baseMinor === 0));
  const legacyBenefit = sellerPreview ? deliveryBenefitLabel(cart.delivery?.benefit) : undefined;
  const unknown = !free && (fee === null || delivery?.unverified);
  return (
    <>
      {method === "delivery" && (
        <div className="c34-money text-meta">
          <span>{!free && !unknown && delivery?.payee === "courier" ? "Доставка курьеру" : "Доставка"}</span>
          <strong>
            {free
              ? (legacyBenefit ?? "Бесплатно")
              : unknown
                ? "Согласуем после заказа"
                : fee === undefined
                  ? "Рассчитаем по адресу"
                  : formatMinor(fee ?? 0, currency)}
          </strong>
        </div>
      )}
      {total && (
        <>
          <Divider />
          <div className="c34-money text-title-3">
            <span>К оплате</span>
            <strong className="text-title-3">{formatMinor(total.totalMinor, currency)}</strong>
          </div>
        </>
      )}
    </>
  );
}
