import { useNavigate, useRouterState } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { sellerHistory } from "../../../../app/shell/tab-history";
import type { SellerPackingList, SellerPackingRow } from "../../../../shared/contracts/workday";
import { formatInterval } from "../../../../shared/datetime";
import { Card } from "../../../../ui/Card";
import { ListItem } from "../../../../ui/ListItem";
import { ProductPhoto } from "../../../../ui/PackingProducts";
import { ProductImage } from "../../../../ui/ProductImage";
import { Sheet } from "../../../../ui/Sheet";
import { useR6Return } from "../orders/r6-return";
import { countdown } from "./countdown";
import { useVisibleClock } from "./PackingCarousel";
import { PackingDays } from "./PackingDays";
import { PastOrders } from "./PastOrders";
import { packingOrders, totalRows } from "./packing-groups";
import { orderCount } from "./workday-ui";

export function Packing({
  store,
  account,
  data,
  more,
  busy,
  moreError,
}: {
  store: string;
  account: string;
  data: SellerPackingList;
  more: () => void;
  busy: boolean;
  moreError?: string;
}) {
  const now = useVisibleClock();
  const location = useRouterState({ select: (state) => state.location });
  const navigate = useNavigate();
  useR6Return(`${store}:${account}`, location.href, data.rev);
  const { day, today, windows, hasTimes } = data;
  const pastOn = location.search.past === "show";
  const view = ["products", "time", "day"].includes(location.search.view ?? "") ? "products" : "orders";
  const totalOpen = location.search.total === "open" || location.search.view === "day";
  const windowId = location.search.window;
  const anchored = useRef<string>(undefined);
  const [row, setRow] = useState<SellerPackingRow>();
  useEffect(() => {
    if (windowId === undefined || anchored.current === location.href || sellerHistory.position(location.href) > 0)
      return;
    const frame = requestAnimationFrame(() => {
      anchored.current = location.href;
      document.getElementById(`packing-${windowId}`)?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [windowId, location.href]);

  const select = (next: { day?: string; view?: "orders" | "products"; total?: "open"; past?: "show" | "hide" }) =>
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
        className="r6-product-total"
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
    <div className="r6-assembly flex flex-col gap-3">
      <PackingDays
        store={store}
        day={day}
        today={today}
        select={(day) => select({ day })}
        calendar={() =>
          void navigate({
            to: "/seller/workday/calendar",
            search: { ...location.search, store, day, purpose: "packing", back: location.href },
          })
        }
      />
      {past && (
        <PastOrders
          compact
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
      <div className="r6-segment">
        <button type="button" aria-pressed={view === "orders"} onClick={() => select({ view: "orders" })}>
          По заказам
        </button>
        <button type="button" aria-pressed={view === "products"} onClick={() => select({ view: "products" })}>
          По товарам
        </button>
      </div>
      {!windows.length ? (
        <Card className="r6-card">
          <p className="text-label">{day === today ? "Сегодня всё собрано" : "На этот день собирать нечего"}</p>
        </Card>
      ) : (
        <>
          {view === "products" && hasTimes && (
            <div className="r6-card">
              <button
                type="button"
                className="r6-link"
                aria-expanded={totalOpen}
                onClick={() => select({ view: "products", total: totalOpen ? undefined : "open" })}
              >
                Итого за день {totalOpen ? "⌄" : "›"}
              </button>
              {totalOpen && rows(totalRows(windows))}
            </div>
          )}
          {view === "products" && !hasTimes ? (
            <Card className="r6-card">{rows(totalRows(windows))}</Card>
          ) : (
            windows.map((entry) => (
              <section key={entry.id} id={`packing-${entry.id}`} className="contents">
                <h2
                  className={`r6-window ${entry.passed ? "text-status-danger-foreground" : !entry.id ? "r6-muted" : ""}`}
                >
                  {entry.id ? formatInterval(entry.id) : "Без времени"}
                  <span>
                    {(entry.passed || (entry.id && countdown(day, entry.id, data.timeZone, now))) && (
                      <>
                        {" "}
                        ·{" "}
                        <span className={entry.passed ? "text-status-danger-foreground" : undefined}>
                          {entry.passed ? "Время прошло" : countdown(day, entry.id, data.timeZone, now)}
                        </span>
                      </>
                    )}{" "}
                    · {orderCount(entry.count)}
                  </span>
                </h2>
                {view === "products" ? (
                  <Card className="r6-card">{rows(entry.rows)}</Card>
                ) : (
                  packingOrders(entry.rows).map((order) => (
                    <button
                      type="button"
                      className="r6-card r6-assembly-card"
                      key={order.number}
                      onClick={() => openOrder(order.number)}
                    >
                      <div className="r6-between">
                        <h3>
                          №{order.number} · {order.name ?? "Имя не указано"}
                        </h3>
                        <ChevronRight size={18} className="r6-muted" />
                      </div>
                      <div className="r6-sub">осталось собрать {order.rows.length}</div>
                      <div className="r6-capsules">
                        {order.rows.map((item) => (
                          <span className="r6-capsule" key={JSON.stringify([item.productId, item.variantId])}>
                            <ProductImage
                              fit="contain"
                              image={item.image}
                              alt=""
                              className="r6-product-photo"
                              sizes="26px"
                            />
                            <span>
                              {item.name} {item.variant} ×{item.quantity}
                            </span>
                          </span>
                        ))}
                      </div>
                    </button>
                  ))
                )}
              </section>
            ))
          )}
        </>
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
                order.window && `к ${formatInterval(order.window)}`,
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
    </div>
  );
}
