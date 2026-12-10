import { useNavigate, useSearch } from "@tanstack/react-router";
import { Clock3, Info, Package, Store, Truck, Wallet } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { defaultShopTimeZone, formatReceivingTime, receivingTimeAfterOrder } from "../../../shared/datetime";
import { errorKind } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Divider } from "../../../ui/Divider";
import { EmptyState } from "../../../ui/EmptyState";
import { ProductImage } from "../../../ui/ProductImage";
import { imageSource } from "../../../ui/product-image";
import { SkeletonBlock } from "../../../ui/SkeletonBlock";
import { BuyerCashbackSummary } from "../../cashback";
import { useOrder } from "../api";
import { clearDoneAnimation, hasDoneAnimation, readOrderNumber } from "../session";
import { animateDone } from "./animate-done";
import { DoneDelivery } from "./DoneDelivery";
import { PaymentHelp } from "./PaymentExtras";

const plural = new Intl.PluralRules("ru");
function quantityLabel(count: number) {
  const word = { one: "товар", few: "товара", many: "товаров", other: "товара", zero: "товаров", two: "товара" };
  return `${count} ${word[plural.select(count)]}`;
}
const keepShop = (previous: { shop?: string }) => ({ shop: previous.shop });
const unavailableTitle = "Заказ недоступен";

export function DoneScreen() {
  const search = useSearch({ strict: false });
  const number =
    ("order" in search && typeof search.order === "number" ? search.order : undefined) ?? readOrderNumber();
  return <DoneOrder key={number} number={number} />;
}

function DoneOrder({ number }: { number?: number }) {
  const query = useOrder(number);
  const navigate = useNavigate();
  const inaccessible = query.isError && errorKind(query.error) === "access";
  const order = inaccessible ? undefined : query.data;
  const ready = !!order;
  const pending = !!number && query.isPending;
  const title = ready ? "Заказ оформлен" : pending ? "Заказ" : unavailableTitle;
  useLayoutEffect(() => {
    document.title = title;
  }, [title]);
  const [animate] = useState(() => number !== undefined && hasDoneAnimation(number));
  const skin = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (number !== undefined && ready) {
      clearDoneAnimation(number);
      heading.current?.focus({ preventScroll: true });
    }
  }, [number, ready]);
  useEffect(() => {
    if (animate && ready && skin.current) return animateDone(skin.current);
  }, [animate, ready]);
  const home = () => void navigate({ to: "/", search: keepShop, replace: true });
  const open = () => {
    if (order)
      void navigate({
        to: "/orders/$number",
        params: { number: String(order.number) },
        search: keepShop,
        replace: true,
      });
  };
  const transfer = order?.transferReview;
  const pickup = order?.receiving.mode === "pickup";
  const address =
    order?.receiving.mode === "delivery"
      ? [order.receiving.address, order.receiving.apartment && `кв. ${order.receiving.apartment}`]
          .filter(Boolean)
          .join(", ")
      : order?.fulfillment.mode === "pickup"
        ? order.fulfillment.pickup.address
        : undefined;
  return (
    <section className="r1-done-shell flex h-[calc(var(--app-height)-var(--safe-top)-var(--safe-bottom))] min-h-0 flex-col">
      <main
        id="screen-content"
        tabIndex={-1}
        className="r1-done-content min-h-0 flex-1 overflow-y-auto overscroll-contain px-(--page-x) pt-8 pb-6"
      >
        {order ? (
          <section ref={skin} className={`r1-done grid gap-5 ${animate ? "r1-done-animate" : ""}`}>
            <div className="r1-done-check flex w-full justify-center text-primary-text" aria-hidden="true">
              <svg aria-hidden="true" width="88" height="88" viewBox="0 0 88 88" fill="none">
                <circle
                  className="r1-check-circle"
                  cx="44"
                  cy="44"
                  r="40"
                  stroke="currentColor"
                  strokeWidth="4"
                  pathLength="1"
                  transform="rotate(-90 44 44)"
                />
                <path
                  className="r1-check-tick"
                  d="M26 45 39 58 63 32"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength="1"
                />
              </svg>
            </div>
            {!!order.lines.length && (
              <div
                className="r1-done-photos flex min-h-12 items-center justify-center pl-2.5"
                role="img"
                aria-label={quantityLabel(order.lines.length)}
              >
                {order.lines.slice(0, 3).map((line) => (
                  <span
                    key={line.lineId ?? line.variantId}
                    className="r1-done-photo -ml-2.5 flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border-2 border-card bg-card text-muted-foreground"
                    aria-hidden
                  >
                    <ProductImage
                      {...imageSource(line.image ?? undefined)}
                      alt=""
                      priority
                      sizes="48px"
                      className="size-full"
                      fallback={<Package size={24} aria-hidden />}
                    />
                  </span>
                ))}
                {order.lines.length > 3 && (
                  <span
                    className="r1-done-photo r1-done-more -ml-2.5 flex size-12 shrink-0 items-center justify-center rounded-md border-2 border-card bg-secondary text-label text-muted-foreground"
                    aria-hidden
                  >
                    +{order.lines.length - 3}
                  </span>
                )}
              </div>
            )}
            <div className="r1-done-intro grid min-w-0 gap-2 text-center">
              <h1 ref={heading} tabIndex={-1} className="text-title-1 focus:outline-none" aria-live="polite">
                {`Заказ №${order.number} оформлен`}
              </h1>
              <p className="r1-done-payment flex min-w-0 items-start justify-center gap-2 text-meta text-muted-foreground">
                <Wallet size={22} className="shrink-0 text-primary-text" aria-hidden />
                <span>
                  {order.totalMinor === 0
                    ? "Оплата не требуется"
                    : order.paymentState === "confirmed"
                      ? "Заказ оплачен"
                      : order.paymentState === "rejected"
                        ? "Оплата не подтверждена"
                        : order.payment === "cash"
                          ? "Оплата наличными при получении"
                          : (order.receiptAttached ?? order.paymentStatus === "pending_review")
                            ? "Чек отправлен. Магазин проверит оплату."
                            : "Оплата не подтверждена"}
                </span>
              </p>
            </div>
            <div className="r1-done-details grid min-w-0 gap-3">
              <Card>
                {address && (
                  <div className="r1-icon-line flex min-w-0 items-start gap-2.5 [&>p]:min-w-0 [&>p]:wrap-anywhere">
                    {pickup ? (
                      <Store size={22} className="shrink-0 text-primary-text" aria-hidden />
                    ) : (
                      <Truck size={22} className="shrink-0 text-primary-text" aria-hidden />
                    )}
                    <p className="text-meta">{address}</p>
                  </div>
                )}
                <div className="r1-icon-line flex min-w-0 items-start gap-2.5 [&>p]:min-w-0 [&>p]:wrap-anywhere">
                  <Clock3 size={22} className="shrink-0 text-primary-text" aria-hidden />
                  <p className="text-meta">
                    {order.time
                      ? formatReceivingTime(order.time, bootstrap?.timeZone ?? defaultShopTimeZone)
                      : receivingTimeAfterOrder}
                  </p>
                </div>
                <Divider />
                <div className="c34-money text-title-3">
                  <span>Сумма заказа</span>
                  <strong>{formatMinor(order.totalMinor, order.currency)}</strong>
                </div>
                {order.cashback && order.telegramLinked && !order.cashback.spendMinor && (
                  <BuyerCashbackSummary cashback={order.cashback} currency={order.currency} />
                )}
                <DoneDelivery order={order} />
              </Card>
              {transfer && (transfer.credentialsChanged || transfer.differenceMinor !== 0) && (
                <Card className="r1-transfer-notice bg-primary-soft!">
                  <div className="r1-icon-line flex min-w-0 items-start gap-2.5 [&>p]:min-w-0 [&>p]:wrap-anywhere">
                    <Info size={22} className="shrink-0 text-primary-text" aria-hidden />
                    <div className="space-y-2">
                      {transfer.differenceMinor !== 0 && (
                        <p className="text-label">
                          {transfer.differenceMinor > 0 ? "Доплата" : "Переплата"}{" "}
                          {formatMinor(Math.abs(transfer.differenceMinor), order.currency)}
                        </p>
                      )}
                      <p className="text-meta">
                        {transfer.credentialsChanged
                          ? "Магазин проверит перевод по прежним реквизитам"
                          : "Магазин проверит перевод"}
                      </p>
                    </div>
                  </div>
                </Card>
              )}
            </div>
            <PaymentHelp label="Помощь с оплатой" />
          </section>
        ) : pending ? (
          <section className="r1-done-loading space-y-5" aria-label="Загрузка заказа" aria-busy="true">
            <SkeletonBlock className="mx-auto size-22 rounded-pill" />
            <SkeletonBlock className="mx-auto h-12 w-28" />
            <SkeletonBlock className="mx-auto h-8 w-3/4" />
            <SkeletonBlock className="h-44 rounded-xl" />
          </section>
        ) : (
          <EmptyState
            title={unavailableTitle}
            action={number && query.isError && !inaccessible ? "Повторить" : undefined}
            onAction={() => void query.refetch()}
          />
        )}
      </main>
      {!pending && (
        <div className="r1-done-actions mx-(--page-x) mb-3 grid shrink-0 gap-2 [&_button]:whitespace-normal [&_button]:shadow-float">
          <Button full size="lg" onClick={home}>
            На главную
          </Button>
          {order && (
            <Button full size="lg" variant="secondary" className="bg-card!" onClick={open}>
              Открыть заказ
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
