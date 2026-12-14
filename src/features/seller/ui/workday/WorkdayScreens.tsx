import { useNavigate, useRouterState } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { sellerHistory } from "../../../../app/shell/tab-history";
import { defaultShopTimeZone, shopDateTime } from "../../../../shared/datetime";
import { Card } from "../../../../ui/Card";
import { EmptyState } from "../../../../ui/EmptyState";
import { IconButton } from "../../../../ui/IconButton";
import { useSellerCalendar, useSellerPacking } from "../../orders-api";
import { SellerOrdersShell } from "../orders/SellerOrdersShell";
import { useVisibleClock } from "./PackingCarousel";
import { Packing } from "./PackingContent";
import { orderCount } from "./workday-ui";

const dateLabel = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("ru", { month: "long", year: "numeric", timeZone: "UTC" });
const formattedDay = (day: string) => dateLabel.format(new Date(`${day}T12:00:00Z`));

export function PackingScreen() {
  const active = useRouterState({
    select: (state) => state.location.pathname.replace(/\/$/u, "") === "/seller/workday/packing",
  });
  if (!active) return null;
  return (
    <SellerOrdersShell r6 title="Список сборки">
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
  const clockScope = `${today}:${timeZone || defaultShopTimeZone}`;
  const previous = useRef(clockScope);
  useEffect(() => {
    if (previous.current !== clockScope) {
      previous.current = clockScope;
      void query.refetch();
    }
  }, [clockScope, query.refetch]);
  return (
    <QueryBoundary query={query} template="list">
      {(data) => (
        <Packing
          key={data.day}
          store={store}
          account={account}
          data={data}
          more={() => query.data?.past?.cursor && query.more.mutate(query.data.past.cursor)}
          busy={query.more.isPending}
          moreError={query.more.error?.message}
        />
      )}
    </QueryBoundary>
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
              search: { ...location.search, store, day, purpose: undefined, month: undefined, back: undefined },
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
