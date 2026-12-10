import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { Clock3, Store, Truck } from "lucide-react";
import { useState } from "react";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import type { OrderStage } from "../../../shared/contracts/buyer-order";
import { orderLineKey } from "../../../shared/contracts/order-changes";
import { formatBuyerReceivingTime, receivingTimeAfterOrder, shopDateTime } from "../../../shared/datetime";
import { errorKind, HttpError } from "../../../shared/http-error";
import { beforeRegularDiscount } from "../../../shared/regular-orders";
import { buyerOrderSearch, shopTimeZone } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { EmptyState } from "../../../ui/EmptyState";
import { FavoriteOrderSnapshot } from "../../../ui/FavoriteOrderSnapshot";
import { ListItem } from "../../../ui/ListItem";
import { ProductRow } from "../../../ui/ProductRow";
import { PurchaseTotals } from "../../checkout";
import { ContactSheet } from "../../contact";
import { BuyerEditEntry, TimeControls } from "../../order-changes";
import { OrderReview } from "../../reviews";
import { useBuyerOrder } from "../api";
import { buyerStageLabel } from "./active-orders";
import { OrderPayment, savedCompositionSheet } from "./OrderPayment";
import { OrderSheets } from "./OrderSheets";
import { useOrderNotifications } from "./useOrderNotifications";
import { WatchOrder } from "./WatchOrder";

export function OrderScreen() {
  const { number: raw } = useParams({ from: "/orders/$number" });
  const number = Number(raw);
  const query = useBuyerOrder(number);
  const order = query.data;
  const navigate = useNavigate();
  const { repeat: repeatEntry, changed, notificationAction } = useSearch({ from: "/orders/$number" });
  const [sheet, setSheet] = useState<
    "cancel" | "repeat" | "proof" | "contacts" | "login" | "top-up" | "refund" | undefined
  >(
    repeatEntry === "1"
      ? "repeat"
      : notificationAction === "proof"
        ? "proof"
        : notificationAction === "pay"
          ? "top-up"
          : savedCompositionSheet(order, changed),
  );
  useOrderNotifications(number, order?.stage, notificationAction);
  const close = () => {
    setSheet(undefined);
    if (changed)
      void navigate({
        to: "/orders/$number",
        params: { number: raw },
        search: (previous) => ({ ...buyerOrderSearch(previous), changed: undefined }),
        replace: true,
        resetScroll: false,
      });
  };
  const home = () => void navigate({ to: "/", search: buyerOrderSearch });
  const header = <Header title={`Заказ №${raw}`} />;
  if (
    !Number.isSafeInteger(number) ||
    number <= 0 ||
    (query.error instanceof HttpError && query.error.code === "NOT_FOUND")
  )
    return (
      <Screen template="order" header={header}>
        <EmptyState title="Заказ недоступен" action="К покупкам" onAction={home} />
      </Screen>
    );
  if (query.isError && errorKind(query.error) === "access")
    return (
      <Screen template="order" header={header}>
        <EmptyState title="Войдите в магазин" action="Войти" onAction={() => setSheet("login")} />
        <ContactSheet
          mode={sheet === "login" ? "telegram" : undefined}
          close={() => {
            close();
            void query.refetch();
          }}
        />
      </Screen>
    );
  const disabled = query.isError;
  const stages: OrderStage[] = [
    "placed",
    "accepted",
    order?.receiving.mode === "pickup" ? "ready" : "handed",
    "completed",
  ];
  const address =
    order?.receiving.mode === "delivery"
      ? [order.receiving.address, order.receiving.apartment && `кв. ${order.receiving.apartment}`]
          .filter(Boolean)
          .join(", ")
      : order?.fulfillment.mode === "pickup"
        ? order.fulfillment.pickup.address
        : "";
  return (
    <Screen template="order" header={header} state={{ query }} contentClassName="r1-order">
      {order && (
        <>
          {query.isError && (
            <p role="status">
              Обновлено {shopDateTime(query.dataUpdatedAt, shopTimeZone).time}
              <Button variant="ghost" onClick={() => void query.refetch()}>
                Повторить
              </Button>
            </p>
          )}
          <Card className="r1-status space-y-3">
            <h2 className="text-title-2">{buyerStageLabel(order.stage, order.receiving.mode)}</h2>
            {order.stage === "placed" && <p>Магазин скоро возьмёт заказ в работу</p>}
            {order.stage !== "cancelled" && (
              <ol className="grid grid-cols-4 gap-2 text-small" aria-label="Этапы заказа">
                {stages.map((stage, index) => (
                  <li key={stage} aria-current={stage === order.stage ? "step" : undefined}>
                    <div
                      className={`mb-1 h-1 rounded-pill ${index <= stages.indexOf(order.stage) ? "bg-primary" : "bg-border"}`}
                    />
                    {buyerStageLabel(stage, order.receiving.mode)}
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <WatchOrder order={order} refresh={() => void query.refetch()} />
          <Card>
            <h2 className="flex items-center gap-2.5 text-title-3">
              {order.receiving.mode === "delivery" ? (
                <Truck size={22} className="shrink-0 text-primary-text" aria-hidden />
              ) : (
                <Store size={22} className="shrink-0 text-primary-text" aria-hidden />
              )}
              {order.receiving.mode === "delivery" ? "Доставка" : "Самовывоз"}
            </h2>
            {address && <p className="text-meta wrap-anywhere">{address}</p>}
            {order.fulfillment.mode === "delivery" &&
              order.fulfillment.payee === "courier" &&
              (order.fulfillment.feeMinor === null || order.fulfillment.unverified) && (
                <p className="text-meta">Оплата курьеру</p>
              )}
            <p className="flex items-start gap-2.5">
              <Clock3 size={22} className="shrink-0 text-primary-text" aria-hidden />
              <span>{order.time ? formatBuyerReceivingTime(order.time) : receivingTimeAfterOrder}</span>
            </p>
          </Card>
          <TimeControls
            number={number}
            revision={order.version}
            time={order.time}
            timeZone={shopTimeZone}
            change={order.timeChange}
            editable={order.canCancel}
            compositionPending={!!order.composition?.expiresAt}
            initialOpen={notificationAction === "time"}
          />
          <BuyerEditEntry order={order} />
          {order.composition && (
            <ListItem
              title={order.composition.expiresAt ? "Магазин предлагает замену" : "Изменения заказа"}
              subtitle="Посмотреть изменения"
              onClick={() =>
                void navigate({
                  to: "/orders/$number/changes",
                  params: { number: String(number) },
                  search: buyerOrderSearch,
                })
              }
            />
          )}
          <div id="order-items" />
          {order.adjustments?.some((a) => a.kind === "favorite_product") ? (
            <FavoriteOrderSnapshot
              order={order}
              lineAfter={
                order.stage === "completed" ? (line) => <OrderReview number={number} line={line} /> : undefined
              }
            />
          ) : (
            <Card className="r1-order-lines space-y-3">
              <h2 className="text-title-3">Состав заказа</h2>
              {order.lines.map((line) => (
                <div key={orderLineKey(line)} className="space-y-3">
                  <ProductRow
                    name={line.name}
                    unit={line.unit}
                    image={line.image ?? undefined}
                    quantity={line.quantity}
                    amountMinor={beforeRegularDiscount(line.totalMinor, line.variantId, order.adjustments)}
                    currency={order.currency}
                    variant="order"
                  />
                  {order.stage === "completed" && <OrderReview number={number} line={line} />}
                </div>
              ))}
            </Card>
          )}
          <PurchaseTotals {...order} done />
          <OrderPayment
            order={order}
            onTopUp={() => setSheet("top-up")}
            refundDetails={() => setSheet("refund")}
            replaceProof={() => setSheet("proof")}
          />
          <div className="r1-order-actions grid gap-3">
            <Button
              full
              variant="secondary"
              className="bg-card!"
              onClick={() =>
                void navigate({
                  to: "/orders/$number/chat",
                  params: { number: String(number) },
                  search: buyerOrderSearch,
                })
              }
            >
              Чат с магазином
            </Button>
            <Button full variant="secondary" onClick={() => setSheet("contacts")}>
              Связь с магазином
            </Button>
            {order.canReplaceProof && !order.topUp?.status && (
              <Button full variant="secondary" disabled={disabled} onClick={() => setSheet("proof")}>
                {order.debtMinor ? "Прислать чек" : "Заменить подтверждение оплаты"}
              </Button>
            )}
            {order.canCancel && (
              <Button full variant="secondary" disabled={disabled} onClick={() => setSheet("cancel")}>
                Отменить заказ
              </Button>
            )}
            <Button full disabled={disabled} onClick={() => setSheet("repeat")}>
              Повторить заказ
            </Button>
            <Button full variant="ghost" onClick={() => void navigate({ to: "/orders", search: buyerOrderSearch })}>
              Мои заказы
            </Button>
            <Button full variant="ghost" onClick={home}>
              К покупкам
            </Button>
          </div>
          <OrderSheets {...{ sheet, order, close, number, changed }} refresh={() => void query.refetch()} />
        </>
      )}
    </Screen>
  );
}
