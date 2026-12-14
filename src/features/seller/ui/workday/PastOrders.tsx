import type { ReactNode } from "react";
import type { SellerPackingList, SellerPackingRow, SellerPastOrder } from "../../../../shared/contracts/workday";
import { formatInterval } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { PackingOrderCard } from "./PackingOrderCard";
import { totalRows } from "./packing-groups";

export function pastOrderTime(order: SellerPastOrder, today: string) {
  const date = new Intl.DateTimeFormat("ru", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    ...(order.day.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" as const } : {}),
  }).format(new Date(`${order.day}T12:00:00Z`));
  return `${date}, ${order.window ? (/^\d{2}:\d{2}$/u.test(order.window) ? `к ${order.window}` : formatInterval(order.window)) : "Без времени"}`;
}

export function PastOrders({
  past,
  today,
  view,
  renderProducts,
  openOrder,
  more,
  busy,
  moreError,
}: {
  past: NonNullable<SellerPackingList["past"]>;
  today: string;
  view: "orders" | "products";
  renderProducts: (rows: SellerPackingRow[]) => ReactNode;
  openOrder: (number: number) => void;
  more: () => void;
  busy: boolean;
  moreError?: string;
}) {
  if (!past.count) return null;
  return (
    <section className="r6-overdue" aria-label="С прошлых дней">
      <h2 className="r6-banner">С прошлых дней · {past.count}</h2>
      {past.cursor && (
        <p className="r6-sub">
          Показано {past.rows.length} из {past.count}
        </p>
      )}
      {view === "products"
        ? renderProducts(totalRows(past.rows))
        : past.rows.map((order) => (
            <PackingOrderCard
              key={order.number}
              order={order}
              original={pastOrderTime(order, today)}
              open={() => openOrder(order.number)}
            />
          ))}
      {moreError && (
        <p role="alert" className="r6-sub">
          {moreError}
        </p>
      )}
      {past.cursor && (
        <Button full variant="secondary" loading={busy} onClick={more}>
          Показать ещё
        </Button>
      )}
    </section>
  );
}
