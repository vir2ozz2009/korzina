import { useNavigate, useSearch } from "@tanstack/react-router";
import { Clock3, Info, Package, Store, Truck, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatBuyerReceivingTime, receivingTimeAfterOrder } from "../../../shared/datetime";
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
import "./done.css";

const plural = new Intl.PluralRules("ru");
function quantityLabel(count: number) {
  const word = { one: "товар", few: "товара", many: "товаров", other: "товара", zero: "товаров", two: "товара" };
  return `${count} ${word[plural.select(count)]}`;
}
const keepShop = (previous: { shop?: string }) => ({ shop: previous.shop });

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
  const [animate] = useState(() => number !== undefined && hasDoneAnimation(number));
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (number !== undefined && ready) {
      clearDoneAnimation(number);
      heading.current?.focus({ preventScroll: true });
    }
  }, [number, ready]);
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
  const pending = !!number && query.isPending;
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
    <section className="r1-done-shell">
      <main id="screen-content" tabIndex={-1} className="r1-done-content">
        {order ? (
          <section className={`r1-done ${animate ? "r1-done-animate" : ""}`}>
            <div className="r1-done-check" aria-hidden="true">
              <svg aria-hidden="true" width="88" height="88" viewBox="0 0 88 88" fill="none">
                <circle
                  className="r1-check-circle"
                  cx="44"
                  cy="44"
                  r="40"
                  stroke="currentColor"
                  strokeWidth="4"
                  pathLength="1"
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
              <div className="r1-done-photos" role="img" aria-label={quantityLabel(order.lines.length)}>
                {order.lines.slice(0, 3).map((line, i) => (
                  <span
                    key={line.lineId ?? line.variantId}
                    className="r1-done-photo"
                    style={{ animationDelay: `${0.8 + i * 0.1}s` }}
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
                  <span className="r1-done-photo r1-done-more" style={{ animationDelay: "1.1s" }} aria-hidden>
                    +{order.lines.length - 3}
                  </span>
                )}
              </div>
            )}
            <div className="r1-done-intro">
              <h1 ref={heading} tabIndex={-1} className="text-title-1" aria-live="polite">
                Заказ №{order.number} оформлен
              </h1>
              <p className="r1-done-payment text-meta text-muted-foreground">
                <Wallet size={22} aria-hidden />
                <span>
                  {order.totalMinor === 0
                    ? "Оплата не требуется"
                    : order.payment === "cash"
                      ? "Оплата наличными при получении"
                      : "Чек отправлен. Магазин проверит оплату."}
                </span>
              </p>
            </div>
            <div className="r1-done-details">
              <Card>
                {address && (
                  <div className="r1-icon-line">
                    {pickup ? <Store size={22} aria-hidden /> : <Truck size={22} aria-hidden />}
                    <p className="text-meta">{address}</p>
                  </div>
                )}
                <div className="r1-icon-line">
                  <Clock3 size={22} aria-hidden />
                  <p className="text-meta">
                    {order.time ? formatBuyerReceivingTime(order.time) : receivingTimeAfterOrder}
                  </p>
                </div>
                <Divider />
                <div className="r1-money text-title-3">
                  <span>Сумма заказа</span>
                  <strong>{formatMinor(order.totalMinor, order.currency)}</strong>
                </div>
                {order.cashback && order.telegramLinked && !order.cashback.spendMinor && (
                  <BuyerCashbackSummary cashback={order.cashback} currency={order.currency} />
                )}
              </Card>
              {transfer && (transfer.credentialsChanged || transfer.differenceMinor !== 0) && (
                <Card className="r1-transfer-notice">
                  <div className="r1-icon-line">
                    <Info size={22} aria-hidden />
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
            title="Заказ недоступен"
            action={number && query.isError && !inaccessible ? "Повторить" : undefined}
            onAction={() => void query.refetch()}
          />
        )}
      </main>
      {!pending && (
        <div className="r1-done-actions">
          {order && (
            <Button full size="lg" onClick={open}>
              Открыть заказ
            </Button>
          )}
          <Button full size="lg" variant="secondary" className="r1-white-button" onClick={home}>
            К покупкам
          </Button>
        </div>
      )}
    </section>
  );
}
