import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ChevronRight, MapPin, MessageCircle, Store } from "lucide-react";
import { useEffect, useState } from "react";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { formatShopTimestamp, shopDateTime } from "../../../shared/datetime";
import { errorKind, HttpError } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { buyerOrderSearch, shopTimeZone } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { EmptyState } from "../../../ui/EmptyState";
import { IconButton } from "../../../ui/IconButton";
import { LoginRequired } from "../../contact";
import { TimeControls } from "../../order-changes";
import { useChatUnread } from "../../order-chat";
import { useBuyerOrder } from "../api";
import { OrderPayment, savedCompositionSheet } from "./OrderPayment";
import { OrderProducts } from "./OrderProducts";
import { OrderReplacement } from "./OrderReplacement";
import { OrderSheets } from "./OrderSheets";
import { OrderStatus } from "./OrderStatus";
import { useOrderNotifications } from "./useOrderNotifications";
import { WatchOrder } from "./WatchOrder";

export function OrderScreen() {
  const { number: raw } = useParams({ from: "/orders/$number" });
  const number = Number(raw);
  const query = useBuyerOrder(number);
  const order = query.data;
  const navigate = useNavigate();
  const { repeat, changed, notificationAction, focus, proposal } = useSearch({ from: "/orders/$number" });
  const [sheet, setSheet] = useState<string | undefined>(repeat === "1" ? "repeat" : undefined);
  const unread = useChatUnread(number, !!order?.telegramLinked);
  const pending = !!order?.composition?.lines.some((line) => line.status === "pending");
  const paymentPending = order?.topUp?.status === "pending_review";
  useOrderNotifications(number, order?.stage, notificationAction);
  useEffect(() => {
    if (!order || pending) return;
    const next =
      notificationAction === "proof"
        ? "proof"
        : notificationAction === "pay"
          ? "top-up"
          : savedCompositionSheet(order, changed);
    if (next) setSheet(next);
  }, [order?.number, changed, notificationAction, pending, order]);
  useEffect(() => {
    if (!order || !focus) return;
    const id = focus === "composition" ? order.composition?.id : order.timeChange?.id;
    if (proposal && id !== proposal) return;
    const element = document.getElementById(focus === "composition" ? "r5-proposal" : "r5-time-proposal");
    element?.scrollIntoView({ block: "start" });
    element?.focus({ preventScroll: true });
  }, [order?.number, order?.composition?.id, order?.timeChange?.id, focus, proposal, order]);
  const close = () => {
    setSheet(undefined);
    if (changed)
      void navigate({
        to: "/orders/$number",
        params: { number: raw },
        search: buyerOrderSearch,
        replace: true,
        resetScroll: false,
      });
  };
  const openChat = () =>
    void navigate({ to: "/orders/$number/chat", params: { number: raw }, search: buyerOrderSearch });
  const header = (
    <Header
      title={`Заказ №${raw}`}
      subtitle={order ? formatShopTimestamp(order.createdAt, shopTimeZone) : undefined}
      actions={
        <div className="relative">
          <IconButton aria-label={`Сообщения${unread ? `, непрочитанных: ${unread}` : ""}`} onClick={openChat}>
            <MessageCircle size={22} />
          </IconButton>
          {!!unread && <b className="count-badge absolute right-0 top-0">{unread}</b>}
        </div>
      }
    />
  );
  const home = () => void navigate({ to: "/", search: buyerOrderSearch });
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
        <LoginRequired retry={() => void query.refetch()} />
      </Screen>
    );
  const disabled = query.isError || query.isFetching;
  const finished = order?.stage === "completed" || order?.stage === "cancelled";
  const paymentAction =
    !pending &&
    !paymentPending &&
    (order?.topUp?.status === "rejected" ||
      !!order?.debtMinor ||
      (order?.canReplaceProof && order.paymentStatus === "rejected"));
  const cta = pending
    ? undefined
    : paymentAction
      ? order?.topUp?.status === "rejected" || order?.paymentStatus === "rejected"
        ? "Прислать чек"
        : "Доплатить"
      : order?.compositionAccess?.allowed
        ? "Изменить заказ"
        : finished
          ? "Повторить заказ"
          : undefined;
  const primary = () => {
    if (paymentAction) setSheet(cta === "Прислать чек" ? "proof" : "top-up");
    else if (order?.compositionAccess?.allowed)
      void navigate({ to: "/orders/$number/edit", params: { number: raw }, search: buyerOrderSearch });
    else setSheet("repeat");
  };
  const address =
    order?.receiving.mode === "delivery"
      ? [order.receiving.address, order.receiving.apartment && `кв. ${order.receiving.apartment}`]
          .filter(Boolean)
          .join(", ")
      : order?.fulfillment.mode === "pickup"
        ? order.fulfillment.pickup.address
        : "";
  return (
    <Screen
      template="order"
      className="r5-region"
      header={header}
      state={{ query }}
      footer={
        cta && (
          <Button full size="lg" disabled={disabled} onClick={primary}>
            {cta}
          </Button>
        )
      }
    >
      {order && (
        <div className="page r5-order" data-r5-order>
          {query.isError && (
            <p role="status">
              Обновлено {shopDateTime(query.dataUpdatedAt, shopTimeZone).time}
              <Button variant="ghost" onClick={() => void query.refetch()}>
                Повторить
              </Button>
            </p>
          )}
          <OrderStatus order={order} />
          <OrderReplacement order={order} />
          {!pending && (
            <OrderPayment
              order={order}
              onTopUp={() => setSheet("top-up")}
              refundDetails={() => setSheet("refund")}
              replaceProof={() => setSheet("proof")}
            />
          )}
          <TimeControls
            number={number}
            revision={order.version}
            time={order.time}
            timeZone={shopTimeZone}
            change={order.timeChange}
            editable={order.canCancel}
            compositionPending={pending}
            initialOpen={notificationAction === "time"}
            compact
            receiving={
              <>
                <div className="receiving-row">
                  {order.receiving.mode === "pickup" ? <Store size={22} /> : <MapPin size={22} />}
                  <span>
                    {order.receiving.mode === "pickup" ? "Самовывоз" : "Доставка"}
                    {address && ` · ${address}`}
                  </span>
                </div>
                {order.fulfillment.mode === "delivery" && order.fulfillment.payee === "courier" && (
                  <p className="courier-payment">Оплата курьеру</p>
                )}
              </>
            }
          />
          <div id="order-items" />
          <OrderProducts order={order} />
          <Card className="r5-card order-summary">
            <strong>Итого {formatMinor(order.totalMinor, order.currency)}</strong>
            <span>
              {order.totalMinor === 0
                ? "Оплата не требуется"
                : `${order.paymentOption?.name ?? (order.payment === "cash" ? "Наличными" : "Перевод")} · ${order.paymentStatus === "confirmed" && !order.debtMinor ? "оплачено" : "к оплате"}`}
            </span>
          </Card>
          <button type="button" className="contact-row r5-card" onClick={() => setSheet("contacts")}>
            <MessageCircle size={22} />
            <span className="grow">Связаться с магазином</span>
            <ChevronRight size={18} className="muted" />
          </button>
          <WatchOrder order={order} refresh={() => void query.refetch()} />
          {order.canCancel && (
            <button type="button" className="quiet-button" disabled={disabled} onClick={() => setSheet("cancel")}>
              Отменить заказ
            </button>
          )}
          <OrderSheets
            sheet={pending && ["top-up", "proof"].includes(sheet ?? "") ? undefined : sheet}
            order={order}
            close={close}
            number={number}
            changed={changed}
            refresh={() => void query.refetch()}
          />
        </div>
      )}
    </Screen>
  );
}
