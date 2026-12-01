import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Copy, Phone } from "lucide-react";
import type { ReactNode } from "react";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import type { SellerOrder } from "../../../../shared/contracts/seller-order";
import { deliveryBenefitLabel } from "../../../../shared/delivery-benefit";
import { formatMinor } from "../../../../shared/money";
import { Avatar } from "../../../../ui/Avatar";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { CashbackSummary } from "../../../cashback";
import { TelegramContact } from "../customers/TelegramContact";
import { methodLabel, PaymentPill, StagePill, StageProgress } from "./OrderIndicators";
import { paymentLabel } from "./OrderPaymentSheet";
import type { OrderAction } from "./order-actions";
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
    : undefined;
  return (
    <>
      <Card>
        <p className="text-meta text-muted-foreground">Клиент видит №{order.number}</p>
        <div className="flex flex-wrap gap-1.5">
          <StagePill stage={order.stage} method={receiving.mode} />
          <PaymentPill
            status={order.paymentStatus}
            stage={order.stage}
            debt={canPay ? balance.debtMinor : undefined}
            refund={canPay ? balance.refundMinor : undefined}
            currency={order.currency}
          />
        </div>
        <StageProgress stage={order.stage} method={receiving.mode} />
      </Card>
      <Card>
        <h2 className="text-title-3">Покупатель</h2>
        {order.customerId ? (
          <button
            type="button"
            className="flex min-h-11 items-center gap-3 text-left text-primary-text"
            aria-label={order.customerName ?? "Имя не указано"}
            onClick={() => {
              rememberCustomerSource(
                `/seller/customers/${encodeURIComponent(order.customerId as string)}`,
                currentHref,
              );
              void navigate({
                to: "/seller/customers/$id",
                params: { id: order.customerId as string },
                search: { store },
              });
            }}
          >
            <Avatar name={order.customerName ?? "Покупатель"} />
            {order.customerName ?? "Имя не указано"}
          </button>
        ) : (
          <p>{order.customerName ?? "Имя не указано"}</p>
        )}
        <TelegramContact username={order.telegramUsername} />
        {order.phone && (
          <a href={`tel:${order.phone}`} className="inline-flex min-h-11 items-center gap-2 text-primary-text">
            <Phone aria-hidden="true" size={18} />
            {order.phone}
          </a>
        )}
      </Card>
      {composition}
      {order.cashback && (
        <Card>
          <CashbackSummary
            cashback={order.cashback}
            currency={order.currency}
            stage={order.stage}
            paid={order.paymentStatus === "confirmed"}
            done
          />
        </Card>
      )}
      <Card>
        <h2 className="text-title-3">Получение</h2>
        <p className="text-label">{methodLabel[receiving.mode]}</p>
        {address && (
          <>
            <p>{address}</p>
            <Button
              variant="soft"
              icon={<Copy aria-hidden="true" size={16} />}
              onClick={() => void navigator.clipboard.writeText(address)}
            >
              Скопировать адрес
            </Button>
          </>
        )}
        {delivery && receiving.acceptedWithoutPoint && <p className="text-meta">Адрес не проверен на карте</p>}
        {receiving.comment && <p className="break-words">{receiving.comment}</p>}
        {fulfillment.mode === "delivery" &&
          fulfillment.tariff === "after_order" &&
          order.stage !== "cancelled" &&
          canPay &&
          (!order.deliveryAssigned || balance.outstandingMinor > 0) && (
            <Button full variant="secondary" disabled={pending} onClick={() => action("setDeliveryFee")}>
              Назначить стоимость доставки
            </Button>
          )}
      </Card>
      {canPay && (
        <Card>
          <h2 id="order-payment" tabIndex={-1} className="scroll-mt-24 text-title-3">
            Оплата · {order.paymentOption?.name ?? paymentLabel[order.payment]}
          </h2>
          {order.topUpPayment && <p>Способ доплаты · {order.topUpPayment.name}</p>}
          <dl className="space-y-1">
            <div className="flex justify-between gap-2">
              <dt>Товары</dt>
              <dd>{amount(order.itemsMinor)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Доставка</dt>
              <dd>{amount(order.deliveryMinor)}</dd>
            </div>
            <div className="flex justify-between gap-2 text-label">
              <dt>Итого магазину</dt>
              <dd>{amount(order.totalMinor)}</dd>
            </div>
          </dl>
          {order.stage !== "cancelled" && order.deliveryBenefit && (
            <p>
              {deliveryBenefitLabel(order.deliveryBenefit)}
              {order.deliveryBenefit.state === "applied" && (
                <>
                  {" "}
                  · Исходная доставка {amount(order.deliveryBenefit.baseMinor ?? 0)} · скидка{" "}
                  {amount(order.deliveryBenefit.amountMinor)} · К доплате за доставку 0 ₽
                </>
              )}
            </p>
          )}
          {fulfillment.mode === "delivery" && fulfillment.payee === "courier" && (
            <p>Доставку оплачивают курьеру{fulfillment.feeMinor !== null && ` · ${amount(fulfillment.feeMinor)}`}</p>
          )}
          <p>
            {paymentLabel[balance.latestPayment?.method ?? order.payment]} · Получено {amount(balance.paidMinor)}
          </p>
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
          {canPay ? (
            <div className="grid gap-2">
              {(order.paymentStatus === "pending_review" || order.topUp?.status === "pending_review") &&
                order.receipts.length > 0 && (
                  <Button full disabled={pending} onClick={() => action("confirmTransfer")}>
                    Проверить перевод
                  </Button>
                )}
              {order.paymentStatus !== "pending_review" &&
                order.topUp?.status !== "pending_review" &&
                order.receipts.length > 0 && (
                  <Button full variant="secondary" disabled={pending} onClick={() => action("confirmTransfer")}>
                    Просмотр чеков
                  </Button>
                )}
              <Button full variant="soft" disabled={pending} onClick={() => action("recordPayment")}>
                Записать оплату
              </Button>
              {balance.latestPayment && (
                <Button full variant="secondary" disabled={pending} onClick={() => action("correctPayment")}>
                  Исправить оплату
                </Button>
              )}
              {balance.debtMinor > 0 && (
                <Button full variant="secondary" disabled={pending} onClick={() => action("waiveDue")}>
                  Списать долг
                </Button>
              )}
              {balance.refundMinor > 0 && (
                <Button full variant="secondary" disabled={pending} onClick={() => action("markRefundReturned")}>
                  Вернул
                </Button>
              )}
              {!!order.availableRefundMinor && (
                <Button full variant="secondary" disabled={pending} onClick={() => action("openRefund")}>
                  Открыть возврат
                </Button>
              )}
              {!!order.cashbackReturnUnits?.length && order.stage === "completed" && (
                <Button full variant="secondary" disabled={pending} onClick={() => action("returnCashback")}>
                  Вернуть кэшбэк
                </Button>
              )}
            </div>
          ) : (
            <p className="text-meta text-muted-foreground">Оплата доступна для просмотра</p>
          )}
        </Card>
      )}
    </>
  );
}
