import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import type { RegularForecast } from "../../../shared/contracts/regular-orders";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { EmptyState } from "../../../ui/EmptyState";
import { ErrorState } from "../../../ui/ErrorState";
import { SkeletonRow } from "../../../ui/SkeletonRow";
import { OrderListCard } from "../../seller";
import { useRegularForecast, useRegularOrders } from "../api";
export function buyerNoun(count: number) {
  const two = count % 100;
  if (two >= 11 && two <= 14) return "покупателей";
  const one = count % 10;
  return one === 1 ? "покупатель" : one >= 2 && one <= 4 ? "покупателя" : "покупателей";
}
export function Forecast({ store, account }: { store: string; account: string }) {
  const query = useRegularForecast(store, account, true),
    [expanded, setExpanded] = useState(false);
  const rows: RegularForecast[] = query.data?.pages.flatMap((page) => page.rows) ?? [];
  return (
    <section
      className="ro-seller-forecast grid min-w-0 gap-3 border-y border-border py-4"
      aria-label="Подсказка для закупки"
    >
      <h2 className="ro-h2 text-title-3 font-semibold">Могут заказать в ближайшие 7 дней</h2>
      {query.isLoading ? (
        <SkeletonRow />
      ) : query.isError ? (
        <div className="ro-grid grid gap-3" role="alert">
          <p>Не удалось загрузить</p>
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Повторить
          </Button>
        </div>
      ) : !rows.length ? (
        <p className="ro-copy text-meta leading-5 text-muted-foreground">Пока нечего ожидать</p>
      ) : (
        <>
          <div className="ro-forecast-rows grid gap-3 [&>div]:min-w-0">
            {rows.slice(0, expanded ? rows.length : 5).map((row) => (
              <div key={`${row.variantId}:${row.unit}`}>
                <p className="ro-forecast-line text-meta wrap-anywhere">
                  {row.name} {row.unit} — {row.quantity} шт. · {row.buyers} {buyerNoun(row.buyers)}
                </p>
              </div>
            ))}
          </div>
          {expanded && query.hasNextPage && (
            <Button variant="ghost" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
              Ещё
            </Button>
          )}
          {rows.length > 5 && (
            <button
              type="button"
              className="ro-link inline-flex min-h-11 items-center text-left text-meta leading-5 font-semibold text-primary-strong"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? "Скрыть" : "Ещё"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
export function ActiveOrders({ store, account }: { store: string; account: string }) {
  const query = useRegularOrders(store, account),
    navigate = useNavigate(),
    location = useRouterState({ select: (s) => s.location });
  const page = query.data && !("unchanged" in query.data) ? query.data : undefined;
  const open = (number: number) =>
    void navigate({
      to: "/seller/orders/$number",
      params: { number: String(number) },
      search: { shop: location.search.shop, store, back: location.href },
    });
  return (
    <section
      className="ro-active-orders grid min-w-0 gap-3 [&>.ro-link]:justify-self-start"
      aria-label="Регулярные заказы в работе"
    >
      <h2 className="ro-h2 text-title-3 font-semibold">Регулярные заказы в работе</h2>
      {query.isLoading ? (
        <div className="ro-orders-loading grid min-w-0 gap-3" role="status" aria-label="Загрузка заказов">
          {[0, 1, 2].map((key) => (
            <Card key={key}>
              <SkeletonRow />
            </Card>
          ))}
        </div>
      ) : query.isError ? (
        <Card>
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        </Card>
      ) : !page?.orders.length ? (
        <Card>
          <EmptyState title="Сейчас нет регулярных заказов в работе" />
        </Card>
      ) : (
        <div className="ro-order-cards grid min-w-0 gap-3">
          {page.orders.map((order) => (
            <OrderListCard
              key={order.number}
              order={order}
              money={page.money}
              timeZone={page.timeZone}
              pending={false}
              open={() => open(order.number)}
              next={() => open(order.number)}
            />
          ))}
        </div>
      )}
      <button
        type="button"
        className="ro-link inline-flex min-h-11 items-center text-left text-meta leading-5 font-semibold text-primary-strong"
        onClick={() =>
          void navigate({ to: "/seller/orders", search: { shop: location.search.shop, store, regular: "1" } })
        }
      >
        Все регулярные заказы
      </button>
    </section>
  );
}
