import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Header } from "../../../app/shell/Header";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { Screen } from "../../../app/shell/Screen";
import type { OrderSummary } from "../../../shared/contracts/buyer-order";
import { formatBuyerReceivingTime, formatShopDate } from "../../../shared/datetime";
import { errorKind } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { buyerOrderSearch, shopTimeZone } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { EmptyState } from "../../../ui/EmptyState";
import { ProductImage } from "../../../ui/ProductImage";
import { StatusPill } from "../../../ui/StatusPill";
import { ContactSheet, PhoneExit, startContactLogin } from "../../contact";
import { ApplicationList, useApplications } from "../../made-to-order";
import { useBuyerOrders } from "../api";
import { buyerStageLabel } from "./active-orders";
import { RepeatSheet } from "./RepeatSheet";

export function OrderListScreen() {
  const [login, setLogin] = useState(false);
  const [repeat, setRepeat] = useState<OrderSummary>();
  const applications = useApplications();
  const active = useBuyerOrders("active");
  const completed = useBuyerOrders("completed");
  const navigate = useNavigate();
  const group = (query: typeof active, title: string, finished: boolean) => (
    <QueryBoundary query={query} template="list">
      {(data) => {
        const rows = data.pages.flatMap((p) => p.orders);
        if (!rows.length) return finished ? null : <p className="muted">Активных заказов нет</p>;
        return (
          <>
            <h2 className={`group-title ${finished ? "completed-heading" : ""}`}>{title}</h2>
            {rows.map((item) => {
              const open = () =>
                void navigate({
                  to: "/orders/$number",
                  search: buyerOrderSearch,
                  params: { number: String(item.number) },
                });
              return (
                <Card className="r5-card order-list-card" key={item.number}>
                  <button
                    type="button"
                    className="order-card-open"
                    onClick={open}
                    aria-label={`Открыть заказ №${item.number}`}
                  >
                    <span className="inline-between">
                      <strong>Заказ №{item.number}</strong>
                      {finished && <StatusPill>{buyerStageLabel(item.stage, item.method)}</StatusPill>}
                    </span>
                    <span className="muted">
                      {formatMinor(item.totalMinor, item.currency)} ·{" "}
                      {finished || !item.time
                        ? formatShopDate(item.createdAt, shopTimeZone, "long")
                        : formatBuyerReceivingTime(item.time, shopTimeZone).toLocaleLowerCase("ru")}
                    </span>
                  </button>
                  <div className="order-thumbs">
                    <button
                      type="button"
                      className="thumbs"
                      aria-label={`Открыть состав заказа №${item.number}`}
                      onClick={open}
                    >
                      {item.images?.map((image, i) => (
                        <span className="photo-box size-11" key={["first", "second", "third"][i]}>
                          <ProductImage image={image} alt="" sizes="44px" className="size-full" />
                        </span>
                      ))}
                      {(item.lineCount ?? 0) > 3 && <span>+{(item.lineCount ?? 0) - 3}</span>}
                    </button>
                    {finished ? (
                      <Button variant="soft" className="repeat-small" onClick={() => setRepeat(item)}>
                        Повторить
                      </Button>
                    ) : (
                      <StatusPill tone="primary">{buyerStageLabel(item.stage, item.method)}</StatusPill>
                    )}
                  </div>
                </Card>
              );
            })}
            {query.hasNextPage && (
              <Button
                full
                variant="secondary"
                loading={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {query.isFetchNextPageError ? "Повторить" : "Показать ещё"}
              </Button>
            )}
            {query.isFetchNextPageError && <p role="alert">Не удалось загрузить заказы</p>}
          </>
        );
      }}
    </QueryBoundary>
  );
  return (
    <Screen template="list" className="r5-region" header={<Header title="Мои заказы" />}>
      {active.isError && errorKind(active.error) === "access" ? (
        <>
          <EmptyState
            title="Войдите в магазин"
            action="Войти"
            onAction={() => {
              startContactLogin();
              setLogin(true);
            }}
          />
          <PhoneExit />
        </>
      ) : (
        <div className="page r5-orders" data-r5-orders>
          <ApplicationList />
          {group(active, "Активные", false)}
          {group(completed, "Завершённые", true)}
          {active.isSuccess &&
            completed.isSuccess &&
            applications.isSuccess &&
            !applications.data.pages.some((page) => page.items.length) &&
            !active.data.pages.some((p) => p.orders.length) &&
            !completed.data.pages.some((p) => p.orders.length) && (
              <EmptyState title="Заказов пока нет" action="В магазин" onAction={() => void navigate({ to: "/" })} />
            )}
        </div>
      )}
      <ContactSheet
        mode={login ? "telegram" : undefined}
        close={() => {
          setLogin(false);
          void active.refetch();
          void completed.refetch();
        }}
      />
      {repeat && <RepeatSheet number={repeat.number} currency={repeat.currency} close={() => setRepeat(undefined)} />}
    </Screen>
  );
}
