import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import { formatMinor } from "../../../shared/money";
import { Card } from "../../../ui/Card";
import { BuyerCashbackSummary } from "../../cashback";

export function OrderSummary({ order }: { order: BuyerOrder }) {
  const payment =
    order.totalMinor === 0
      ? "Оплата не требуется"
      : `${order.paymentOption?.name ?? (order.payment === "cash" ? "Наличными" : "Перевод")} · ${order.paymentStatus === "confirmed" && !order.debtMinor ? "оплачено" : "к оплате"}`;
  return (
    <Card className="r5-card order-summary">
      <strong>Итого {formatMinor(order.totalMinor, order.currency)}</strong>
      {order.cashback ? (
        <BuyerCashbackSummary
          cashback={order.cashback}
          currency={order.currency}
          stage={order.stage}
          compact
          prefix={payment}
        />
      ) : (
        <span>{payment}</span>
      )}
    </Card>
  );
}
