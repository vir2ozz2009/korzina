import { ChevronRight } from "lucide-react";
import type { SellerPackingList, SellerPastOrder } from "../../../../shared/contracts/workday";
import { formatInterval } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { ProductPhoto } from "../../../../ui/PackingProducts";
import { orderCount } from "./workday-ui";

export function PastOrders({
  compact = false,
  past,
  today,
  pastOn,
  hide,
  show,
  openOrder,
  more,
  busy,
  moreError,
}: {
  compact?: boolean;
  past: NonNullable<SellerPackingList["past"]>;
  today: string;
  pastOn: boolean;
  hide: () => void;
  show: () => void;
  openOrder: (number: number) => void;
  more: () => void;
  busy: boolean;
  moreError?: string;
}) {
  const originalTime = (o: SellerPastOrder) =>
    `${new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", timeZone: "UTC", ...(o.day.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" as const } : {}) }).format(new Date(`${o.day}T12:00:00Z`))}, ${o.window ? (/^\d{2}:\d{2}$/u.test(o.window) ? `к ${o.window}` : formatInterval(o.window)) : "Без времени"}`;
  const overdue = (o: SellerPastOrder) => {
    const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${o.day}T12:00:00Z`)) / 86400000);
    const p = new Intl.PluralRules("ru").select(days);
    return days === 1 ? "вчера" : `${days} ${p === "one" ? "день" : p === "few" ? "дня" : "дней"}`;
  };
  return (
    !!past.count &&
    (pastOn ? (
      <Card className="sh-past-section p-4">
        <div className="sh-past-heading flex items-center justify-between gap-2 text-status-danger-foreground [&>h2]:min-w-0 [&>button]:min-h-11 [&>button]:shrink-0">
          <h2 className="text-title-3">С прошлых дней · {orderCount(past.count)}</h2>
          <button type="button" className="text-label text-muted-foreground" onClick={hide} aria-expanded="true">
            Скрыть
          </button>
        </div>
        <p className="text-caption text-muted-foreground">
          Не собраны. Откройте заказ, чтобы собрать, перенести или отменить.
        </p>
        {past.rows.map((o) => (
          <button
            type="button"
            key={o.number}
            data-past-order={o.number}
            className="sh-past-order flex min-h-11 w-full flex-col gap-2 py-3 text-left [&+.sh-past-order]:border-t [&+.sh-past-order]:border-border"
            aria-label={`Заказ №${o.number}, ${o.name ?? "Имя не указано"}. ${overdue(o)}. ${o.method === "delivery" ? "Доставка" : "Самовывоз"}, нужно было ${originalTime(o)}. ${o.rows.map((r) => `${r.name}, ${r.variant}, не собрано ${r.quantity}`).join("; ")}. Открыть карточку заказа`}
            onClick={() => openOrder(o.number)}
          >
            <span className="sh-past-order-heading flex w-full items-center gap-2 [&>b]:min-w-0 [&>b]:flex-1 [&>b]:wrap-anywhere [&>svg]:shrink-0 [&>svg]:text-muted-foreground">
              <b className="text-body-lg">
                №{o.number} · {o.name ?? "Имя не указано"}
              </b>
              <span className="sh-late-pill inline-flex min-h-6 shrink-0 items-center rounded-pill bg-status-danger px-2 whitespace-nowrap text-status-danger-foreground text-caption">
                {overdue(o)}
              </span>
              <ChevronRight size={20} />
            </span>
            <span className="text-caption text-muted-foreground">
              {o.method === "delivery" ? "Доставка" : "Самовывоз"} · нужно было {originalTime(o)}
            </span>
            <span className="sh-order-products flex min-w-0 flex-wrap gap-1.5">
              {o.rows.map((r) => (
                <span
                  key={JSON.stringify([r.productId, r.variantId])}
                  className="sh-product-chip inline-flex min-h-7 max-w-full items-center gap-1 rounded-pill bg-input py-0.5 pr-2 pl-0.75 [&>span:last-child]:min-w-0 [&>span:last-child]:wrap-anywhere [&:not(:has(.sh-product-photo))]:pl-2 text-caption"
                >
                  <ProductPhoto row={r} small />
                  <span>
                    {r.name} {r.variant} ×{r.quantity}
                  </span>
                </span>
              ))}
            </span>
          </button>
        ))}
        {moreError && (
          <p role="alert" className="text-caption">
            {moreError}
          </p>
        )}
        {past.cursor && (
          <Button full variant="secondary" loading={busy} onClick={more}>
            Показать ещё
          </Button>
        )}
      </Card>
    ) : compact ? (
      <div className="r6-banner">
        <span>С прошлых дней · {past.count}</span>
        <button type="button" aria-expanded="false" onClick={show}>
          Показать ›
        </button>
      </div>
    ) : (
      <button
        type="button"
        className="sh-past-collapsed flex min-h-14 w-full items-center gap-2 rounded-xl bg-status-danger px-3 py-2 text-left text-status-danger-foreground [&>span]:min-w-0 [&>span]:flex-1 [&>b]:shrink-0 [&>svg]:shrink-0 text-label"
        onClick={show}
        aria-expanded="false"
      >
        <span>С прошлых дней · {orderCount(past.count)}</span>
        <b>Показать</b>
        <ChevronRight size={20} />
      </button>
    ))
  );
}
