import type { BuyerOrder, OrderStage } from "../../../shared/contracts/buyer-order";
import { formatBuyerReceivingTime, formatShopDate, receivingTimeAfterOrder } from "../../../shared/datetime";
import { shopTimeZone } from "../../../shared/shop-api";
import { Card } from "../../../ui/Card";
import { buyerStageLabel } from "./active-orders";
export function OrderStatus({ order }: { order: BuyerOrder }) {
  const finished = order.stage === "completed" || order.stage === "cancelled";
  const time = order.time ? formatBuyerReceivingTime(order.time, shopTimeZone) : receivingTimeAfterOrder;
  const stages: OrderStage[] = [
    "placed",
    "accepted",
    order.receiving.mode === "pickup" ? "ready" : "handed",
    "completed",
  ];
  return (
    <Card className="r5-card order-status">
      <h2>{buyerStageLabel(order.stage, order.receiving.mode)}</h2>
      <p className="muted">
        {finished
          ? `${buyerStageLabel(order.stage, order.receiving.mode)}${order.completedAt ? ` ${formatShopDate(order.completedAt, shopTimeZone, "long")}` : ""}`
          : `${order.receiving.mode === "pickup" ? "Самовывоз" : "Привезём"} ${time[0].toLocaleLowerCase("ru")}${time.slice(1)}`}
      </p>
      <div
        role="img"
        className="order-progress"
        aria-label={`Статус: ${buyerStageLabel(order.stage, order.receiving.mode)}`}
      >
        {stages.map((stage, i) => (
          <span key={stage} className={i <= stages.indexOf(order.stage) ? "active" : ""} />
        ))}
      </div>
    </Card>
  );
}
