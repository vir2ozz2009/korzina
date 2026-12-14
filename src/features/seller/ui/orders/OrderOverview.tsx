import { useNavigate, useRouterState } from "@tanstack/react-router";
import { MessageCircle, MoreHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { SellerOrder } from "../../../../shared/contracts/seller-order";
import { formatShopDay, shopDateTime } from "../../../../shared/datetime";
import { IconButton } from "../../../../ui/IconButton";
import { orderStageClasses } from "../../../../ui/OrderStageScale";
import { SellerChangeSummary, TimeControls } from "../../../order-changes";
import { StageProgress, stageLabel } from "./OrderIndicators";
import type { OrderAction } from "./order-actions";
export function OrderOverview({
  order,
  store,
  pending,
  action,
  more,
}: {
  order: SellerOrder;
  store: string;
  pending: boolean;
  action: (action: OrderAction) => void;
  more: () => void;
}) {
  const [headerTarget, setHeaderTarget] = useState<HTMLElement | null>(null);
  useEffect(() => setHeaderTarget(document.getElementById("r6-order-actions")), []);
  const navigate = useNavigate();
  const source = useRouterState({ select: (state) => state.location.href });
  const replacementPending = !!order.composition?.expiresAt;
  const review = order.paymentStatus === "pending_review" || order.topUp?.status === "pending_review";
  return (
    <>
      {headerTarget &&
        createPortal(
          <>
            {order.permissions.chat && (
              <IconButton
                aria-label="Чат по заказу"
                onClick={() =>
                  void navigate({
                    to: "/seller/orders/$number/chat",
                    params: { number: String(order.number) },
                    search: { store, back: source },
                  })
                }
              >
                <MessageCircle size={22} />
              </IconButton>
            )}
            <IconButton aria-label="Ещё" disabled={pending} onClick={() => more()}>
              <MoreHorizontal size={22} />
            </IconButton>
          </>,
          headerTarget,
        )}
      <div className="r6-card r6-status">
        <h1 className={orderStageClasses[order.stage].text}>{stageLabel(order.stage, order.receiving.mode)}</h1>
        <p>
          {order.time
            ? `${formatShopDay(order.time.date, order.timeZone, Date.now(), true)}${order.time.slotId ? ` к ${order.time.slotId.slice(0, 5)}` : ""}`
            : "Время согласуем"}{" "}
          · {order.receiving.mode === "pickup" ? "самовывоз" : "доставка"}
        </p>
        {order.regular && <div className="r6-sub">Регулярный заказ</div>}
        {order.composition?.by === "buyer" && (
          <div className="r6-changed">
            Изменён покупателем · {shopDateTime(order.composition.createdAt, order.timeZone).time}
          </div>
        )}
        {order.time &&
          order.stage !== "completed" &&
          order.stage !== "cancelled" &&
          `${order.time.date}T${order.time.slotId?.split("-")[1] ?? "23:59"}` <
            (() => {
              const local = shopDateTime(Date.now(), order.timeZone);
              return `${local.date}T${local.time}`;
            })() && <span className="r6-pill danger self-start">Просрочен</span>}
        <StageProgress stage={order.stage} method={order.receiving.mode} />
      </div>
      {order.composition && (
        <SellerChangeSummary change={order.composition} timeZone={order.timeZone} money={order.permissions.payments} />
      )}
      {order.timeChange?.status === "pending" && (
        <TimeControls
          number={order.number}
          revision={order.revision}
          time={order.time}
          timeZone={order.timeZone}
          change={order.timeChange}
          store={store}
          editable={!order.handedOff && order.stage !== "cancelled"}
          compositionPending={replacementPending}
        />
      )}
      {order.permissions.payments && review && order.receipts.length > 0 && (
        <div className="r6-wait">
          <span>Покупатель прислал чек</span>
          <button type="button" disabled={pending} onClick={() => action("confirmTransfer")}>
            Проверить ›
          </button>
        </div>
      )}
      {order.fulfillment.mode === "delivery" &&
        order.fulfillment.tariff === "after_order" &&
        order.stage !== "cancelled" &&
        order.permissions.payments &&
        (!order.deliveryAssigned || order.balance.outstandingMinor > 0) && (
          <div className="r6-wait">
            <span>Назначьте стоимость доставки</span>
            <button type="button" disabled={pending} onClick={() => action("setDeliveryFee")}>
              Указать ›
            </button>
          </div>
        )}
      {order.receiving.mode === "delivery" && order.receiving.acceptedWithoutPoint && (
        <div className="r6-wait">
          <span>Адрес не проверен на карте</span>
        </div>
      )}
    </>
  );
}
