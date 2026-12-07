import type { ReactNode } from "react";
import type { BuyerOrder } from "../shared/contracts/buyer-order";
import type { OrderLine } from "../shared/contracts/order-changes";
import { orderLineKey } from "../shared/contracts/order-changes";
import type { SellerOrder } from "../shared/contracts/seller-order";
import { deliveryBenefitLabel } from "../shared/delivery-benefit";
import { favoriteLine } from "../shared/favorite-line";
import { formatMinor } from "../shared/money";
import { Card } from "./Card";
import { Price } from "./Price";
import { ProductImage } from "./ProductImage";
import { imageSource } from "./product-image";

export function FavoriteOrderSnapshot({
  order,
  headingId,
  lineAfter,
}: {
  order: BuyerOrder | SellerOrder;
  headingId?: string;
  lineAfter?: (line: OrderLine) => ReactNode;
}) {
  const amount = (value: number) => formatMinor(value, order.currency);
  const paid = "balance" in order ? order.balance.paidMinor : order.composition?.totals.paidMinor;
  const confirmed = order.paymentStatus === "confirmed" && !("debtMinor" in order && order.debtMinor);
  const delivery = order.fulfillment.mode === "delivery" ? order.fulfillment : null;
  const deliveryBenefit = order.stage === "cancelled" ? undefined : deliveryBenefitLabel(order.deliveryBenefit);
  const deliveryFee = delivery?.payee === "courier" ? delivery.feeMinor : order.deliveryMinor;
  const deliveryLabel =
    deliveryBenefit ??
    (delivery?.feeMinor === null ? "Согласуем отдельно" : deliveryFee ? amount(deliveryFee) : "Бесплатно");
  return (
    <>
      <Card className="favorite-order-snapshot">
        <h2 id={headingId} tabIndex={headingId ? -1 : undefined} className="scroll-mt-24 text-title-3">
          Состав заказа
        </h2>
        {order.lines.map((line) => {
          const favorite = favoriteLine(line, order.adjustments, order.currency);
          return (
            <div key={orderLineKey(line)} className="space-y-3">
              {favorite ? (
                <div key={orderLineKey(line)} className="favorite-product-row">
                  <ProductImage
                    {...imageSource(line.image ?? undefined)}
                    alt={line.name}
                    className="h-19 w-17 shrink-0"
                  />
                  <div>
                    <h3>
                      {line.name} · {line.quantity} шт.
                    </h3>
                    <p className="favorite-muted">{line.unit}</p>
                    <Price
                      amountMinor={line.totalMinor}
                      oldMinor={favorite.oldMinor}
                      currency={order.currency}
                      size="title-3"
                    />
                    <p className="favorite-muted">{favorite.priceReason}</p>
                  </div>
                </div>
              ) : (
                <div key={orderLineKey(line)} className="favorite-money-row">
                  <span>
                    {line.name} · {line.unit} × {line.quantity}
                  </span>
                  <span>{amount(line.totalMinor)}</span>
                </div>
              )}
              {lineAfter?.(line)}
            </div>
          );
        })}
        {delivery && (
          <div className="favorite-money-row">
            <span>{delivery.payee === "courier" ? "Доставка курьеру" : "Доставка"}</span>
            <span>{deliveryLabel}</span>
          </div>
        )}
        <div className="favorite-money-row text-title-3 leading-6">
          <span>{confirmed && (paid === undefined || paid === order.totalMinor) ? "Оплачено" : "Итого"}</span>
          <span>{amount(order.totalMinor)}</span>
        </div>
        <p className="favorite-muted">
          Условия сохранены при оформлении. Новые проценты программы этот заказ не меняют.
        </p>
      </Card>
      {"packed" in order && order.packed.length > 0 && (
        <Card>
          <p className="text-meta text-muted-foreground">
            Собрано {order.packed.length} из {order.lines.length}
          </p>
          {order.lines
            .filter((line) => order.packed.includes(orderLineKey(line)))
            .map((line) => (
              <p key={orderLineKey(line)}>
                Собрано · {line.name} · {line.unit}
              </p>
            ))}
        </Card>
      )}
    </>
  );
}
