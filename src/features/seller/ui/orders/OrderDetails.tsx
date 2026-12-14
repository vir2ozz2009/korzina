import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Copy, MapPin, Phone, Send } from "lucide-react";
import { type ReactNode, useState } from "react";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { useToast } from "../../../../app/shell/ToastProvider";
import type { SellerOrder } from "../../../../shared/contracts/seller-order";
import { formatMinor } from "../../../../shared/money";
import { Avatar } from "../../../../ui/Avatar";
import { Card } from "../../../../ui/Card";
import { IconButton } from "../../../../ui/IconButton";
import { CashbackSummary } from "../../../cashback";
import { TimeControls } from "../../../order-changes";
import { OrderMoneyActions } from "./OrderMoneyActions";
import { OrderMoneyTotals } from "./OrderMoneyTotals";
import { paymentLabel } from "./OrderPaymentSheet";
import { noMoneyRefund, type OrderAction } from "./order-actions";
import { ReceiptDocument } from "./ReceiptDocument";

export function OrderDetails({
  order,
  store,
  pending,
  action,
  composition,
}: {
  order: SellerOrder;
  store: string;
  pending: boolean;
  action: (action: OrderAction) => void;
  composition: ReactNode;
}) {
  const { receiving, fulfillment, balance } = order;
  const navigate = useNavigate();
  const currentHref = useRouterState({ select: (state) => state.location.href });
  const toast = useToast();
  const [totalOpen, setTotalOpen] = useState(false);
  const amount = (value: number) => formatMinor(value, order.currency);
  const canPay = order.permissions.payments;
  const delivery = receiving.mode === "delivery";
  const address = delivery
    ? [
        receiving.address,
        receiving.apartment && `кв. ${receiving.apartment}`,
        receiving.entrance && `подъезд ${receiving.entrance}`,
        receiving.floor && `этаж ${receiving.floor}`,
        receiving.intercom && `домофон ${receiving.intercom}`,
      ]
        .filter(Boolean)
        .join(", ")
    : fulfillment.mode === "pickup"
      ? fulfillment.pickup?.address
      : undefined;
  const name = order.customerName ?? "Имя не указано";
  return (
    <>
      <Card className="r6-card r6-customer">
        <Avatar
          name={name}
          initials={name
            .split(/\s+/u)
            .map((part) => Array.from(part)[0])
            .join("")
            .slice(0, 2)}
        />
        {order.customerId ? (
          <button
            type="button"
            className="name"
            onClick={() => {
              rememberCustomerSource(`/seller/customers/${encodeURIComponent(order.customerId)}`, currentHref);
              void navigate({ to: "/seller/customers/$id", params: { id: order.customerId }, search: { store } });
            }}
          >
            {name}
            <span className="r6-muted"> ›</span>
          </button>
        ) : (
          <span className="name grow">{name}</span>
        )}
        {order.phone && (
          <a
            className="r6-contact inline-flex size-11 shrink-0 items-center justify-center rounded-pill"
            aria-label="Позвонить"
            href={`tel:${order.phone}`}
          >
            <Phone size={20} />
          </a>
        )}
        {order.telegramUsername && /^[A-Za-z0-9_]{1,32}$/u.test(order.telegramUsername) && (
          <a
            className="r6-contact inline-flex size-11 shrink-0 items-center justify-center rounded-pill"
            aria-label="Написать в Telegram"
            href={`https://t.me/${order.telegramUsername}`}
            onClick={(event) => {
              const app = window.Telegram?.WebApp;
              if (app?.initData && app.openTelegramLink) {
                event.preventDefault();
                app.openTelegramLink(`https://t.me/${order.telegramUsername}`);
              }
            }}
          >
            <Send size={20} />
          </a>
        )}
      </Card>
      <Card className="r6-card r6-address">
        {address && (
          <div className="copy">
            <MapPin size={18} className="map-pin" />
            <span>{address}</span>
            {delivery && (
              <IconButton
                className="text-primary-strong"
                aria-label="Скопировать адрес"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(address);
                    toast("Адрес скопирован");
                  } catch {
                    toast("Не удалось скопировать адрес");
                  }
                }}
              >
                <Copy size={19} />
              </IconButton>
            )}
          </div>
        )}
        {!delivery && fulfillment.mode === "pickup" && fulfillment.pickup?.hours && (
          <p className="r6-sub">{fulfillment.pickup.hours}</p>
        )}
        {receiving.comment && <blockquote>{receiving.comment}</blockquote>}
        {order.timeChange?.status !== "pending" && (
          <TimeControls
            number={order.number}
            revision={order.revision}
            time={order.time}
            timeZone={order.timeZone}
            change={order.timeChange}
            store={store}
            editable={!order.handedOff && order.stage !== "cancelled"}
            compositionPending={!!order.composition?.expiresAt}
          />
        )}
      </Card>
      {composition}
      {canPay && (
        <Card className="r6-card r6-total">
          <button
            type="button"
            className="total-title"
            aria-expanded={totalOpen}
            onClick={() => setTotalOpen(!totalOpen)}
          >
            <span>
              Итого <span className="r6-muted">⌄</span>
            </span>
            <strong>{amount(order.totalMinor)}</strong>
          </button>
          {totalOpen && <OrderMoneyTotals order={order} />}
          <h2 id="order-payment" tabIndex={-1} className="r6-payment-label scroll-mt-24">
            {order.totalMinor === 0
              ? "Оплата не требуется"
              : `${order.paymentOption?.name ?? (order.payment === "transfer" ? "Перевод" : paymentLabel[order.payment])} · ${order.paymentStatus === "confirmed" ? "оплачен" : order.paymentStatus === "rejected" ? "не подтверждён" : "не оплачен"}`}
          </h2>
          {order.topUpPayment && <p>Способ доплаты · {order.topUpPayment.name}</p>}
          {fulfillment.mode === "delivery" && fulfillment.payee === "courier" && (
            <p>Доставку оплачивают курьеру{fulfillment.feeMinor !== null && ` · ${amount(fulfillment.feeMinor)}`}</p>
          )}
          {order.stage === "cancelled" && noMoneyRefund(order) ? (
            <p className="text-meta text-muted-foreground">Оплата не получена — возврата денег нет</p>
          ) : (
            (balance.paidMinor > 0 || balance.debtMinor > 0 || balance.refundMinor > 0 || !!order.returnedMinor) && (
              <p>
                {paymentLabel[balance.latestPayment?.method ?? order.payment]} · Получено {amount(balance.paidMinor)}
              </p>
            )
          )}
          {balance.debtMinor > 0 ? (
            <p>Долг клиента {amount(balance.debtMinor)}</p>
          ) : balance.outstandingMinor > 0 && (balance.paidMinor > 0 || !!order.topUp) ? (
            <p>Осталось {amount(balance.outstandingMinor)}</p>
          ) : null}
          {balance.refundMinor > 0 && (
            <p className="text-label">
              {order.stage === "cancelled" || order.refund?.needsAllocation
                ? `Вернуть ${amount(balance.refundMinor)}`
                : `Клиент переплатил ${amount(balance.refundMinor)} — верните`}
            </p>
          )}
          {!!order.returnedMinor && <p>Уже возвращено {amount(order.returnedMinor)}</p>}
          {order.refund?.details?.text && <p className="break-words">{order.refund.details.text}</p>}
          {order.refund?.details?.mediaId && (
            <ReceiptDocument
              store={store}
              number={order.number}
              refund
              receipt={{ id: order.refund.details.mediaId, mime: "image/webp", createdAt: 0 }}
            />
          )}
          {order.refund && <p>{order.refund.details ? "Реквизиты переданы" : "Нужны реквизиты"}</p>}
          {!!order.refund?.cashbackMinor && (
            <p>После выплаты восстановится кэшбэк {amount(order.refund.cashbackMinor)}</p>
          )}
          {balance.receiptReason && order.paymentStatus === "rejected" && (
            <p>Причина отклонения · {balance.receiptReason}</p>
          )}
          {order.cashback &&
            (order.stage !== "cancelled" &&
            !order.cashback.spendMinor &&
            !order.cashback.creditedMinor &&
            !order.cashback.correctionMinor ? (
              <p className="cashback">Кэшбэк покупателю · {amount(order.cashback.earnMinor)} после оплаты</p>
            ) : (
              <CashbackSummary
                cashback={order.cashback}
                currency={order.currency}
                stage={order.stage}
                paid={order.paymentStatus === "confirmed"}
                done
              />
            ))}
          <OrderMoneyActions order={order} pending={pending} action={action} />
        </Card>
      )}
    </>
  );
}
