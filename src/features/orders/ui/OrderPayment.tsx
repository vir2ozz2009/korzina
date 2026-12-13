import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";

export function OrderPayment({
  order,
  onTopUp,
  refundDetails,
  replaceProof,
}: {
  order: BuyerOrder;
  onTopUp?: () => void;
  refundDetails?: () => void;
  replaceProof?: () => void;
}) {
  const cash = (order.topUpPayment?.id ?? order.paymentOption?.id ?? order.payment) === "cash";
  const sent = order.topUp?.status === "pending_review";
  const rejected = order.topUp?.status === "rejected" || order.paymentStatus === "rejected";
  const money = (value: number) => formatMinor(value, order.currency);
  if (
    !order.refundMinor &&
    !order.debtMinor &&
    !sent &&
    !rejected &&
    !order.returnedMinor &&
    order.paymentStatus !== "pending_review"
  )
    return null;
  return (
    <Card className={`r5-card ${order.refundMinor ? "refund-note" : "payment-note"}`} data-r5-money>
      {order.refundMinor ? (
        <>
          <h2>К возврату {money(order.refundMinor)}</h2>
          {order.refund?.details ? (
            <p>Реквизиты переданы, деньги ожидаются</p>
          ) : (
            order.refund && (
              <Button full variant="secondary" onClick={refundDetails}>
                Указать реквизиты
              </Button>
            )
          )}
          {!!order.refund?.cashbackMinor && (
            <p>После денежного возврата восстановится кэшбэк {money(order.refund.cashbackMinor)}</p>
          )}
        </>
      ) : order.debtMinor ? (
        <>
          <h2>К оплате {money(order.debtMinor)}</h2>
          <p className="muted">Подтверждено {money(order.compositionAccess?.paidMinor ?? 0)}</p>
        </>
      ) : null}
      {sent ? (
        <>
          <p>Подтверждение отправлено · повторно платить не нужно</p>
          <Button full variant="secondary" onClick={replaceProof}>
            Заменить чек
          </Button>
        </>
      ) : rejected ? (
        <>
          <p>Магазин не подтвердил оплату</p>
          {order.topUp?.reason && <p>{order.topUp.reason}</p>}
        </>
      ) : (
        order.paymentStatus === "pending_review" && (
          <>
            <p>Чек на проверке</p>
            {order.canReplaceProof && (
              <Button full variant="secondary" onClick={replaceProof}>
                Заменить чек
              </Button>
            )}
          </>
        )
      )}
      {!!order.debtMinor && cash && (
        <>
          <p>Отдайте {order.receiving.mode === "delivery" ? "курьеру при получении" : "при получении"}</p>
          <Button full variant="secondary" onClick={onTopUp}>
            Оплатить иначе
          </Button>
        </>
      )}
      {!order.refund && !!order.returnedMinor && <p>Деньги возвращены</p>}
    </Card>
  );
}

export function savedCompositionSheet(order: BuyerOrder | undefined, changed?: string) {
  if (
    !order ||
    !changed ||
    order.composition?.id !== changed ||
    order.composition.by !== "buyer" ||
    (order.topUpPayment?.id ?? order.paymentOption?.id ?? order.payment) === "cash" ||
    !(order.debtMinor || order.refund)
  )
    return undefined;
  return order.debtMinor ? "top-up" : order.refund && !order.refund.details ? "refund" : undefined;
}
