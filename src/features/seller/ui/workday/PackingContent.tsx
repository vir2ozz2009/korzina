import { useNavigate, useRouterState } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { sellerHistory } from "../../../../app/shell/tab-history";
import type { SellerPackingList, SellerPackingRow } from "../../../../shared/contracts/workday";
import { formatInterval } from "../../../../shared/datetime";
import { Card } from "../../../../ui/Card";
import { Chip } from "../../../../ui/Chip";
import { ListItem } from "../../../../ui/ListItem";
import { ProductPhoto } from "../../../../ui/PackingProducts";
import { Sheet } from "../../../../ui/Sheet";
import { countdown } from "./countdown";
import { useVisibleClock } from "./PackingCarousel";
import { PastOrders } from "./PastOrders";
import { orderCount } from "./workday-ui";

const dateLabel = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", timeZone: "UTC" });
const formattedDay = (day: string) => dateLabel.format(new Date(`${day}T12:00:00Z`));
const windowLabel = (window: string) => formatInterval(window).replace(/(^|–)0/gu, "$1");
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

export function Packing({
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
  const now = useVisibleClock();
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
        className="sh-packing-row flex min-h-18 w-full items-center gap-2.5 py-2 text-left [&>b]:shrink-0 [&>svg]:shrink-0 [&>svg]:text-muted-foreground"
        onClick={() => setRow(item)}
      >
        <ProductPhoto row={item} />
        <span className="sh-packing-product flex min-w-0 flex-1 flex-col gap-0.5 wrap-anywhere">
          <b className="text-body-lg">{item.name}</b>
          <span className="text-caption text-muted-foreground">{item.variant}</span>
        </span>
        <b className="text-label">{item.quantity} шт.</b>
        <ChevronRight size={20} />
      </button>
    ));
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
      <div className="sh-packing-toolbar flex flex-col gap-2">
        <span className="text-caption text-muted-foreground">{formattedDay(day)}</span>
        <div className="sh-packing-view flex gap-2">
          <Chip selected={view === "time"} onClick={() => select({ view: "time" })}>
            По времени
          </Chip>
          <Chip selected={view === "day"} onClick={() => select({ view: "day" })}>
            Весь день
          </Chip>
        </div>
      </div>
      {past && (
        <PastOrders
          past={past}
          today={today}
          pastOn={pastOn}
          hide={() => select({ past: "hide" })}
          show={() => select({ past: "show" })}
          openOrder={openOrder}
          more={more}
          busy={busy}
          moreError={moreError}
        />
      )}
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
            className="sh-packing-window p-4 [&_h2]:scroll-mt-3 scroll-mt-(--screen-header-height)"
          >
            <h2 className={`text-title-3 ${entry.passed ? "text-status-danger-foreground" : ""}`}>
              {entry.id ? `${day === today ? "Сегодня " : ""}${windowLabel(entry.id)}` : "Без времени"}
            </h2>
            <p className={`text-caption ${entry.passed ? "text-status-danger-foreground" : "text-muted-foreground"}`}>
              {entry.passed
                ? "Время прошло"
                : !entry.id
                  ? "Без времени"
                  : countdown(day, entry.id, data.timeZone, now) || formatInterval(entry.id)}{" "}
              · {orderCount(entry.count)}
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
