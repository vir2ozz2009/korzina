import type { SellerOrderSummary } from "../../../../shared/contracts/seller-order";
import { formatShopDate, shopDateTime } from "../../../../shared/datetime";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { goodsCount } from "../../../../ui/goods-count";
import { PaymentPill, StagePill, StageProgress } from "./OrderIndicators";
import { mainAction } from "./order-actions";

export function OrderListCard({
  order,
  money,
  timeZone,
  pending,
  open,
  next,
}: {
  order: SellerOrderSummary;
  money: boolean;
  timeZone: string;
  pending: boolean;
  open: () => void;
  next: () => void;
}) {
  const action = mainAction(order.stage, order.method === "delivery");
  const [day, time] = order.receivingAt.split("T");
  const finished = order.stage === "completed" || order.stage === "cancelled";
  const local = shopDateTime(Date.now(), timeZone);
  const overdue = !!action && !!order.receivingAt && order.receivingAt < `${local.date}T${local.time}`;
  return (
    <article className="r6-card order-row relative">
      <button
        type="button"
        aria-label={`Открыть заказ №${order.number}`}
        onClick={open}
        className="r6-between text-left after:absolute after:inset-0 after:rounded-lg"
      >
        <strong className="r6-row-title">
          {time && time !== "23:59" ? `к ${time} · ` : ""}№{order.number}
        </strong>
        {money && order.totalMinor !== undefined && order.currency && (
          <span className="r6-row-money">{formatMinor(order.totalMinor, order.currency)}</span>
        )}
      </button>
      <div className="r6-sub">
        {order.name ?? "Имя не указано"} · {order.method === "pickup" ? "самовывоз" : "доставка"} ·{" "}
        {goodsCount(order.lines)}
      </div>
      {finished && (
        <div className="r6-sub">
          {day ? `Получение ${formatShopDate(Date.parse(`${day}T12:00:00Z`), "UTC", "long")}` : "Время согласуем"}
        </div>
      )}
      {!!order.buyerChangedAt && (
        <div className="r6-changed">Изменён покупателем · {shopDateTime(order.buyerChangedAt, timeZone).time}</div>
      )}
      <StageProgress stage={order.stage} method={order.method} compact />
      <div className="r6-row-bottom">
        <div className="r6-pills">
          <StagePill stage={order.stage} method={order.method} />
          <PaymentPill
            status={order.paymentStatus}
            stage={order.stage}
            debt={money ? order.debtMinor : undefined}
            refund={money ? order.refundMinor : undefined}
            currency={money ? order.currency : undefined}
          />
          {order.regular && <span className="r6-pill soft">Регулярный</span>}
          {overdue && <span className="r6-pill danger">Просрочен</span>}
        </div>
        {action && (
          <Button
            className={`r6-action relative z-10 ${order.stage === "placed" ? "primary" : ""}`}
            variant={order.stage === "placed" ? "primary" : "soft"}
            loading={pending}
            onClick={next}
          >
            {order.stage === "accepted"
              ? `Собрать · ${order.packed} из ${order.lines}`
              : action.action === "markPickedUp"
                ? "Выдать"
                : action.label}
          </Button>
        )}
      </div>
    </article>
  );
}
