import { useNavigate, useRouterState } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { sellerHistory } from "../../../../app/shell/tab-history";
import type { SellerPackingList, SellerPackingRow, SellerPastOrder } from "../../../../shared/contracts/workday";
import { defaultShopTimeZone, formatInterval, shopDateTime } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Chip } from "../../../../ui/Chip";
import { EmptyState } from "../../../../ui/EmptyState";
import { IconButton } from "../../../../ui/IconButton";
import { ListItem } from "../../../../ui/ListItem";
import { ProductPhoto } from "../../../../ui/PackingProducts";
import { Sheet } from "../../../../ui/Sheet";
import { useSellerCalendar, useSellerPacking } from "../../orders-api";
import { SellerOrdersShell } from "../orders/SellerOrdersShell";
import { useVisibleClock } from "./PackingCarousel";
import { orderCount } from "./workday-ui";
import "./SellerHome.css";

const dateLabel = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("ru", { month: "long", year: "numeric", timeZone: "UTC" });
const formattedDay = (day: string) => dateLabel.format(new Date(`${day}T12:00:00Z`));
const windowLabel = (window: string) => formatInterval(window).replace(/(^|–)0/gu, "$1");

export function PackingScreen() {
  const active = useRouterState({
    select: (state) => state.location.pathname.replace(/\/$/u, "") === "/seller/workday/packing",
  });
  if (!active) return null;
  return (
    <SellerOrdersShell title="Список сборки">
      {(store, _money, account, timeZone, orders, assembly) =>
        orders && assembly ? (
          <PackingQuery key={`${store}:${account}`} store={store} account={account} timeZone={timeZone} />
        ) : (
          <EmptyState title="Сборка недоступна" />
        )
      }
    </SellerOrdersShell>
  );
}

function PackingQuery({ store, account, timeZone }: { store: string; account: string; timeZone?: string }) {
  const day = useRouterState({ select: (s) => s.location.search.day });
  const now = useVisibleClock(),
    today = shopDateTime(now, timeZone || defaultShopTimeZone).date;
  const query = useSellerPacking(store, day ?? today, true, account);
  const previous = useRef(today);
  useEffect(() => {
    if (previous.current !== today) {
      previous.current = today;
      void query.refetch();
    }
  }, [today, query.refetch]);
  return (
    <QueryBoundary query={query} template="list">
      {(data) => (
        <Packing
          key={data.day}
          store={store}
          data={data}
          more={() => query.data?.past?.cursor && query.more.mutate(query.data.past.cursor)}
          busy={query.more.isPending}
          moreError={query.more.error?.message}
        />
      )}
    </QueryBoundary>
  );
}

function totalRows(windows: SellerPackingList["windows"]) {
  const sum = new Map<string, SellerPackingRow>();
  for (const { rows } of windows)
    for (const row of rows) {
      const key = JSON.stringify([row.productId, row.variantId]);
      const total = sum.get(key);
      sum.set(
        key,
        total ? { ...total, quantity: total.quantity + row.quantity, orders: [...total.orders, ...row.orders] } : row,
      );
    }
  return [...sum.values()];
}

function Packing({
  store,
  data,
  more,
  busy,
  moreError,
}: {
  store: string;
  data: SellerPackingList;
  more: () => void;
  busy: boolean;
  moreError?: string;
}) {
  const location = useRouterState({ select: (state) => state.location });
  const navigate = useNavigate();
  const { day, today, windows, hasTimes } = data;
  const pastOn = location.search.past !== "hide";
  const view = location.search.view === "day" ? "day" : "time";
  const windowId = location.search.window;
  const anchored = useRef<string>(undefined);
  const [row, setRow] = useState<SellerPackingRow>();
  useEffect(() => {
    if (
      view !== "time" ||
      windowId === undefined ||
      anchored.current === location.href ||
      sellerHistory.position(location.href) > 0
    )
      return;
    const frame = requestAnimationFrame(() => {
      anchored.current = location.href;
      document.getElementById(`packing-${windowId}`)?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [view, windowId, location.href]);

  const select = (next: { day?: string; view?: "time" | "day"; past?: "show" | "hide" }) =>
    void navigate({
      to: "/seller/workday/packing",
      search: { ...location.search, store, day, view, ...next },
      replace: true,
    });
  const rows = (items: SellerPackingRow[]) =>
    items.map((item) => (
      <button
        type="button"
        key={JSON.stringify([item.productId, item.variantId])}
        className="sh-packing-row"
        onClick={() => setRow(item)}
      >
        <ProductPhoto row={item} />
        <span className="sh-packing-product">
          <b className="text-body-lg">{item.name}</b>
          <span className="text-caption text-muted-foreground">{item.variant}</span>
        </span>
        <b className="text-label">{item.quantity} шт.</b>
        <ChevronRight size={20} />
      </button>
    ));
  const originalTime = (o: SellerPastOrder) =>
    `${new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", timeZone: "UTC", ...(o.day.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" as const } : {}) }).format(new Date(`${o.day}T12:00:00Z`))}, ${o.window ? (/^\d{2}:\d{2}$/u.test(o.window) ? `к ${o.window}` : formatInterval(o.window)) : "Без времени"}`;
  const overdue = (o: SellerPastOrder) => {
    const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${o.day}T12:00:00Z`)) / 86400000);
    const p = new Intl.PluralRules("ru").select(days);
    return days === 1 ? "вчера" : `${days} ${p === "one" ? "день" : p === "few" ? "дня" : "дней"}`;
  };
  const openOrder = (number: number) => {
    sellerHistory.savePosition(location.href, window.scrollY);
    void navigate({
      to: "/seller/orders/$number",
      params: { number: String(number) },
      search: { store, back: location.href },
    });
  };
  const past = data.day === today ? data.past : undefined;
  useEffect(() => {
    if (past?.count === 0 && location.search.past === "hide")
      void navigate({ to: "/seller/workday/packing", search: { ...location.search, past: undefined }, replace: true });
  }, [past?.count, location.search, navigate]);
  return (
    <>
      <div className="sh-packing-toolbar">
        <span className="text-caption text-muted-foreground">{formattedDay(day)}</span>
        <div className="sh-packing-view">
          <Chip selected={view === "time"} onClick={() => select({ view: "time" })}>
            По времени
          </Chip>
          <Chip selected={view === "day"} onClick={() => select({ view: "day" })}>
            Весь день
          </Chip>
        </div>
      </div>
      {!!past?.count &&
        (pastOn ? (
          <Card className="sh-past-section">
            <div className="sh-past-heading">
              <h2 className="text-title-3">С прошлых дней · {orderCount(past.count)}</h2>
              <button
                type="button"
                className="text-label text-muted-foreground"
                onClick={() => select({ past: "hide" })}
                aria-expanded="true"
              >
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
                className="sh-past-order"
                aria-label={`Заказ №${o.number}, ${o.name ?? "Имя не указано"}. ${overdue(o)}. ${o.method === "delivery" ? "Доставка" : "Самовывоз"}, нужно было ${originalTime(o)}. ${o.rows.map((r) => `${r.name}, ${r.variant}, не собрано ${r.quantity}`).join("; ")}. Открыть карточку заказа`}
                onClick={() => openOrder(o.number)}
              >
                <span className="sh-past-order-heading">
                  <b className="text-body-lg">
                    №{o.number} · {o.name ?? "Имя не указано"}
                  </b>
                  <span className="sh-late-pill text-caption">{overdue(o)}</span>
                  <ChevronRight size={20} />
                </span>
                <span className="text-caption text-muted-foreground">
                  {o.method === "delivery" ? "Доставка" : "Самовывоз"} · нужно было {originalTime(o)}
                </span>
                <span className="sh-order-products">
                  {o.rows.map((r) => (
                    <span key={JSON.stringify([r.productId, r.variantId])} className="sh-product-chip text-caption">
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
        ) : (
          <button
            type="button"
            className="sh-past-collapsed text-label"
            onClick={() => select({ past: "show" })}
            aria-expanded="false"
          >
            <span>С прошлых дней · {orderCount(past.count)}</span>
            <b>Показать</b>
            <ChevronRight size={20} />
          </button>
        ))}
      {!windows.length ? (
        <Card>
          <p className="text-label">{day === today ? "Сегодня всё собрано" : "На этот день собирать нечего"}</p>
        </Card>
      ) : view === "day" || !hasTimes ? (
        <Card>{rows(totalRows(windows))}</Card>
      ) : (
        windows.map((entry) => (
          <Card
            key={entry.id}
            id={`packing-${entry.id}`}
            className="sh-packing-window scroll-mt-(--screen-header-height)"
          >
            <h2 className={`text-title-3 ${entry.passed ? "text-status-danger-foreground" : ""}`}>
              {entry.id ? `${day === today ? "Сегодня " : ""}${windowLabel(entry.id)}` : "Без времени"}
            </h2>
            <p className={`text-caption ${entry.passed ? "text-status-danger-foreground" : "text-muted-foreground"}`}>
              {entry.passed ? "Время прошло · " : ""}
              {orderCount(entry.count)}
            </p>
            {rows(entry.rows)}
          </Card>
        ))
      )}

      {row && (
        <Sheet
          open
          onOpenChange={(open) => {
            if (!open) setRow(undefined);
          }}
          title={`${row.name} · ${row.variant} — ${row.quantity} шт.`}
        >
          {row.orders.map((order) => (
            <ListItem
              key={order.number}
              title={[
                `№${order.number}`,
                `${order.quantity} шт`,
                order.window && `к ${windowLabel(order.window)}`,
                order.name ?? "Имя не указано",
              ]
                .filter(Boolean)
                .join(" · ")}
              onClick={() => {
                sellerHistory.savePosition(location.href, window.scrollY);
                setRow(undefined);
                void navigate({
                  to: "/seller/orders/$number",
                  params: { number: String(order.number) },
                  search: { store, back: location.href },
                });
              }}
            />
          ))}
        </Sheet>
      )}
    </>
  );
}

export function OrderCalendarScreen() {
  const active = useRouterState({
    select: (state) => state.location.pathname.replace(/\/$/u, "") === "/seller/workday/calendar",
  });
  if (!active) return null;
  return (
    <SellerOrdersShell title="Календарь">{(store) => <CalendarQuery key={store} store={store} />}</SellerOrdersShell>
  );
}

function CalendarQuery({ store }: { store: string }) {
  const location = useRouterState({ select: (state) => state.location });
  const navigate = useNavigate();
  const query = useSellerCalendar(store, location.search.month);
  return (
    <QueryBoundary query={query} template="list">
      {({ month, today, counts }) => {
        const first = new Date(`${month}-01T12:00:00Z`);
        const offset = (first.getUTCDay() + 6) % 7;
        const selected = location.search.day ?? today;
        const changeMonth = (step: number) => {
          const next = new Date(first);
          next.setUTCMonth(next.getUTCMonth() + step);
          void navigate({
            to: "/seller/workday/calendar",
            search: { ...location.search, store, day: selected, month: next.toISOString().slice(0, 7) },
            replace: true,
          });
        };
        function choose(day: string) {
          sellerHistory.savePosition(location.href, window.scrollY);
          if (location.search.purpose === "orders" && location.search.back) {
            const target = new URL(location.search.back, window.location.origin);
            if (target.pathname === "/seller/orders") {
              target.searchParams.set("day", day);
              void navigate({ href: target.pathname + target.search, replace: true });
              return;
            }
          }
          if (location.search.purpose === "packing") {
            void navigate({
              to: "/seller/workday/packing",
              search: { store, day, view: location.search.view },
              replace: true,
            });
          } else {
            const back = `/seller/workday/calendar?${new URLSearchParams({ store, day, month, ...(location.search.back ? { back: location.search.back } : {}) })}`;
            void navigate({ to: "/seller/orders", search: { store, day, back } });
          }
        }
        return (
          <Card>
            <div className="flex items-center justify-between">
              <IconButton aria-label="Предыдущий месяц" onClick={() => changeMonth(-1)}>
                <ChevronLeft size={20} aria-hidden />
              </IconButton>
              <h2 className="text-label first-letter:uppercase" aria-live="polite">
                {monthLabel.format(first)}
              </h2>
              <IconButton aria-label="Следующий месяц" onClick={() => changeMonth(1)}>
                <ChevronRight size={20} aria-hidden />
              </IconButton>
            </div>
            <div className="grid grid-cols-7 text-center">
              {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((day) => (
                <span key={day} className="pb-2 text-small">
                  {day}
                </span>
              ))}
              {["mon", "tue", "wed", "thu", "fri", "sat"].slice(0, offset).map((day) => (
                <span key={day} />
              ))}
              {Object.entries(counts)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([day, count]) => (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={day === selected}
                    aria-label={`${formattedDay(day)}, ${orderCount(count)}`}
                    onClick={() => choose(day)}
                    className={`flex min-h-12 flex-col items-center justify-center rounded-lg text-label ${day === selected ? "bg-primary-soft text-primary-text" : ""}`}
                  >
                    <span>{Number(day.slice(-2))}</span>
                    <span className="text-micro text-muted-foreground">{count}</span>
                  </button>
                ))}
            </div>
          </Card>
        );
      }}
    </QueryBoundary>
  );
}
