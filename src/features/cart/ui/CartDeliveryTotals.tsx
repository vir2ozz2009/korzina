import type { Cart } from "../../../shared/contracts/cart";
import type { ReceivingAvailability } from "../../../shared/contracts/receiving";
import { hasFreeDeliveryBenefit } from "../../../shared/delivery-benefit";
import { formatMinor } from "../../../shared/money";
import { Divider } from "../../../ui/Divider";

export function CartDeliveryTotals({
  cart,
  currency,
  method,
  shipping,
  total,
}: {
  cart: Cart;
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
  const unknown = !free && (fee === null || delivery?.unverified);
  return (
    <>
      {method === "delivery" && (
        <div className="r1-money">
          <span>{!free && !unknown && delivery?.payee === "courier" ? "Оплата курьеру" : "Доставка"}</span>
          <span className="text-right">
            {free
              ? "Бесплатно"
              : unknown
                ? "Согласуем после заказа"
                : fee === undefined
                  ? "Рассчитаем по адресу"
                  : formatMinor(fee ?? 0, currency)}
          </span>
        </div>
      )}
      {cart.delivery?.missingMinor && !free ? (
        <p className="text-caption">До бесплатной доставки ещё {formatMinor(cart.delivery.missingMinor, currency)}</p>
      ) : null}
      {total && (
        <>
          <Divider />
          <div className="r1-money">
            <span className="text-label">К оплате</span>
            <strong className="text-title-3">{formatMinor(total.totalMinor, currency)}</strong>
          </div>
        </>
      )}
    </>
  );
}
