import type { SellerOrderSummary } from "../../../../shared/contracts/seller-order";
import { formatShopDay } from "../../../../shared/datetime";
import { Card } from "../../../../ui/Card";
import { EmptyState } from "../../../../ui/EmptyState";
import { LegacyOrderListCard } from "./LegacyOrderListCard";
import { stages } from "./OrderIndicators";
import { OrderListCard } from "./OrderListCard";
export function OrderListGroups({
  groups,
  active,
  tab,
  timeZone,
  money,
  hidden,
  toggleOverdue,
  pendingNumber,
  open,
  next,
  now,
}: {
  groups: Map<string, SellerOrderSummary[]>;
  active: boolean;
  tab: "active" | "completed";
  timeZone: string;
  money: boolean;
  hidden: boolean;
  toggleOverdue: () => void;
  pendingNumber?: number;
  open: (order: SellerOrderSummary) => void;
  next: (order: SellerOrderSummary) => void;
  now: number;
}) {
  const compact = active || tab === "completed";
  const RowCard = compact ? OrderListCard : LegacyOrderListCard;
  return (
    <>
      {Array.from(groups, ([key, rows]) => {
        const stage = stages[rows[0].stage];
        const Icon = stage.Icon;
        return (
          <section
            key={key}
            aria-labelledby={`orders-group-${key}`}
            className={compact ? (key === "overdue" ? "r6-overdue" : "contents") : "space-y-2"}
          >
            {compact ? (
              key === "overdue" ? (
                <div className="r6-banner">
                  <span id={`orders-group-${key}`}>Просрочены · {rows.length}</span>
                  <button type="button" aria-expanded={!hidden} onClick={toggleOverdue}>
                    {hidden ? "Показать ›" : "Скрыть"}
                  </button>
                </div>
              ) : (
                <h2 id={`orders-group-${key}`} className={`r6-group ${key === "none" ? "r6-muted" : ""}`}>
                  {key === "none" ? "Время согласуем" : formatShopDay(key, timeZone, now)}
                </h2>
              )
            ) : (
              <h2 id={`orders-group-${key}`} className="flex items-center gap-2 px-1 pt-2 text-label">
                {tab === "active" ? (
                  <>
                    <Icon size={18} aria-hidden="true" />
                    {stage.section} · {rows.length}
                  </>
                ) : (
                  formatShopDay(key, timeZone)
                )}
              </h2>
            )}
            {(key === "overdue" && hidden ? [] : rows).map((order) => (
              <RowCard
                key={order.number}
                order={order}
                money={money}
                timeZone={timeZone}
                pending={pendingNumber === order.number}
                open={() => open(order)}
                next={() => next(order)}
              />
            ))}
          </section>
        );
      })}
    </>
  );
}

export function OrderListEmpty({
  search,
  filters,
  day,
  tab,
  scoped,
  clear,
  reset,
}: {
  search: boolean;
  filters: boolean;
  day: boolean;
  tab: "active" | "completed";
  scoped: boolean;
  clear: () => void;
  reset: () => void;
}) {
  return (
    <Card>
      <EmptyState
        title={
          search
            ? "Ничего не найдено"
            : filters
              ? "По этим фильтрам заказов нет"
              : day
                ? "На этот день заказов нет"
                : tab === "active"
                  ? "Заказов в работе пока нет"
                  : "Завершённых заказов пока нет"
        }
        action={search ? "Очистить поиск" : filters || scoped ? "Сбросить фильтры" : undefined}
        onAction={search ? clear : reset}
      />
    </Card>
  );
}
