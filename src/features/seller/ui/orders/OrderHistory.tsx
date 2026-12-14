import { useState } from "react";
import type { RecordedPayment, SellerOrder } from "../../../../shared/contracts/seller-order";
import { formatShopTimestamp } from "../../../../shared/datetime";
import { formatMinor } from "../../../../shared/money";
import { Card } from "../../../../ui/Card";
import { paymentLabel } from "./OrderPaymentSheet";

const eventLabel: Record<string, string> = {
  "composition.applied": "Состав заказа изменён",
  "order.accept": "Заказ принят",
  "order.setLinePacked": "Отметка сборки",
  "order.setAllPacked": "Изменены отметки сборки",
  "order.markReady": "Сборка завершена",
  "order.handOver": "Передан курьеру",
  "order.markPickedUp": "Выдан",
  "order.complete": "Доставлен",
  "order.cancel": "Заказ отменён",
  "order.cancelled": "Покупатель отменил заказ",
  "order.rollback": "Статус возвращён",
  "order.recordPayment": "Записана оплата",
  "order.correctPayment": "Оплата исправлена",
  "order.confirmTransfer": "Перевод подтверждён",
  "order.rejectProof": "Чек отклонён",
  "order.waiveDue": "Долг списан",
  "order.markRefundReturned": "Возврат отмечен",
  "order.openRefund": "Открыт возврат",
  "order.returnCashback": "Кэшбэк возвращён",
  "order.setDeliveryFee": "Назначена стоимость доставки",
};

export function OrderHistory({ order }: { order: SellerOrder }) {
  const [open, setOpen] = useState(false);
  if (!order.events.length) return null;
  const money = (value: RecordedPayment) =>
    `${paymentLabel[value.method]} · ${formatMinor(value.amountMinor, order.currency)}`;
  return (
    <Card className="r6-card r6-history">
      <button type="button" className="r6-between" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>История · {order.events.length}</span>
        <span className="r6-muted">{open ? "⌄" : "›"}</span>
      </button>
      {open && (
        <ul className="space-y-3">
          {order.events.map((event) => {
            const correction =
              event.event === "order.correctPayment" && event.details
                ? (JSON.parse(event.details) as { previous: RecordedPayment; current: RecordedPayment })
                : undefined;
            return (
              <li key={event.id} className="border-b border-border pb-2 last:border-0">
                <p className="text-label">{eventLabel[event.event] ?? "Изменение заказа"}</p>
                <p className="text-meta text-muted-foreground">
                  <time dateTime={new Date(event.createdAt).toISOString()}>
                    {formatShopTimestamp(event.createdAt, order.timeZone)}
                  </time>{" "}
                  ·{" "}
                  <span>
                    {event.actor.startsWith("guest:") ||
                    event.actor.startsWith("telegram:") ||
                    event.event === "order.cancelled"
                      ? "Покупатель"
                      : "Продавец"}
                  </span>
                </p>
                {correction && order.permissions.payments && (
                  <p className="text-meta">
                    Было · {money(correction.previous)} → {money(correction.current)}
                  </p>
                )}
                {event.reason && <p className="break-words text-meta">{event.reason}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
