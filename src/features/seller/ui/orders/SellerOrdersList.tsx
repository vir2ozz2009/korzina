import { useNavigate, useRouterState } from "@tanstack/react-router";
import { SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { sellerHistory } from "../../../../app/shell/tab-history";
import type { SellerOrderSummary, SellerOrdersQuery } from "../../../../shared/contracts/seller-order";
import { workdayFocus } from "../../../../shared/contracts/workday";
import { formatShopDay, shopDateTime } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { Checkbox } from "../../../../ui/Checkbox";
import { Chip } from "../../../../ui/Chip";
import { IconButton } from "../../../../ui/IconButton";
import { useSellerOrderCommand, useSellerOrderList } from "../../orders-api";
import { periodLabel } from "../sales/dates";
import { useVisibleClock } from "../workday/PackingCarousel";
import { WorkdayDays, workdayLabels } from "../workday/workday-ui";
import { OrderListEmpty, OrderListGroups } from "./OrderListGroups";
import { OrderStageChips } from "./OrderStageChips";
import { groupOrders, OrderFilterSheet } from "./order-list-filters";
import { activeOrderGroups } from "./r6-order-groups";
import { useR6Return } from "./r6-return";
import { SellerOrdersShell } from "./SellerOrdersShell";
export function SellerOrdersList() {
  const { pathname, search } = useRouterState({ select: (state) => state.location });
  if (pathname.replace(/\/$/u, "") !== "/seller/orders") return null;
  return (
    <SellerOrdersShell
      title="Заказы"
      r6={search.tab === "completed" || (!search.day && !search.focus && !search.completedFrom)}
    >
      {(store, money, account) => (
        <OrderList key={`${store}:${account}:${search.back ?? ""}`} store={store} money={money} account={account} />
      )}
    </SellerOrdersShell>
  );
}
type ListFilters = Omit<SellerOrdersQuery, "rev" | "cursor" | "cachedMoney">;
function OrderList({ store, money, account }: { store: string; money: boolean; account: string }) {
  const location = useRouterState({ select: (state) => state.location });
  const navigate = useNavigate();
  const day = typeof location.search.day === "string" ? location.search.day : undefined;
  const focus = workdayFocus.safeParse(location.search.focus).data;
  const { completedFrom, completedTo } = location.search;
  const salesPeriod = completedFrom && completedTo ? { from: completedFrom, to: completedTo } : undefined;
  const scoped = !!day || !!focus || !!salesPeriod;
  const search = location.search.search ?? "";
  const [settled, setSettled] = useState(search);
  useEffect(() => {
    const timeout = setTimeout(() => setSettled(search), 220);
    return () => clearTimeout(timeout);
  }, [search]);
  function changeSearch(value: string) {
    void navigate({
      to: "/seller/orders",
      search: { ...location.search, focus, search: value.slice(0, 80) || undefined },
      replace: true,
      resetScroll: false,
    });
  }
  const chip = !scoped && location.search.tab !== "completed" ? location.search.chip : undefined;
  const now = useVisibleClock();
  const tab = location.search.tab === "completed" ? "completed" : "active";
  const method =
    location.search.method === "pickup" || location.search.method === "delivery" ? location.search.method : undefined;
  const debt = money && tab === "completed" && location.search.debt === "1" ? "1" : undefined;
  const regular = location.search.regular === "1" ? "1" : undefined;
  const selection: ListFilters = {
    regular,
    tab,
    method,
    debt,
    day,
    focus: chip ?? focus,
    completedFrom,
    completedTo,
    search: settled.trim(),
  };
  function changeFilters(
    next: Partial<Omit<ListFilters, "search">> & { chip?: typeof location.search.chip; overdue?: "hide" },
    resetScroll = true,
  ) {
    void navigate({
      to: "/seller/orders",
      search: {
        ...location.search,
        tab,
        method,
        regular,
        debt,
        day,
        focus,
        back: location.search.back,
        completedFrom,
        completedTo,
        store,
        ...next,
      },
      replace: true,
      resetScroll,
    });
  }
  const { list, more } = useSellerOrderList(store, selection, money);
  useR6Return(`${store}:${account}`, location.href, list.data?.rev);
  const base = useSellerOrderList(store, { ...selection, focus: undefined }, money, !!chip);
  const countsPage = chip ? base.list.data : list.data;
  const counts = countsPage?.rev === list.data?.rev ? countsPage?.counts : undefined;
  useEffect(() => {
    if (!chip || !base.list.data || !list.data || base.list.data.rev === list.data.rev) return;
    if (base.list.data.rev < list.data.rev) void base.list.refetch();
    else void list.refetch();
  }, [chip, base.list.data, list.data, base.list.refetch, list.refetch]);
  const [filter, setFilter] = useState<"all" | "pickup" | "delivery">();
  const mutation = useSellerOrderCommand(store);
  const [attempt, setAttempt] = useState<{ number: number; revision: number; key: string }>();
  function open(order: SellerOrderSummary, action?: "next" | "packing") {
    sellerHistory.savePosition(location.href, window.scrollY);
    void navigate({
      to: "/seller/orders/$number",
      params: { number: String(order.number) },
      search: { shop: location.search.shop, store, action, back: location.href },
    });
  }
  function next(order: SellerOrderSummary) {
    if (order.stage !== "placed") return open(order, order.stage === "accepted" ? "packing" : "next");
    const current =
      attempt?.number === order.number && attempt.revision === order.revision
        ? attempt
        : { number: order.number, revision: order.revision, key: crypto.randomUUID() };
    setAttempt(current);
    mutation.mutate({
      number: order.number,
      key: current.key,
      command: { action: "accept", expectedRevision: order.revision },
    });
  }
  const reset = () =>
    changeFilters({
      chip: undefined,
      regular: undefined,
      method: undefined,
      debt: undefined,
      day: undefined,
      focus: undefined,
      completedFrom: undefined,
      completedTo: undefined,
    });
  return (
    <div className={!scoped || tab === "completed" ? "r6-orders flex flex-col gap-3" : "space-y-3"}>
      {scoped ? (
        <fieldset className="flex flex-wrap gap-2" aria-label="Применённые фильтры">
          {day && (
            <Chip selected onClick={() => changeFilters({ day: undefined })}>
              {formatShopDay(day, list.data?.timeZone ?? "UTC")}
            </Chip>
          )}
          {salesPeriod && <span className="text-small">Выполненные заказы · {periodLabel(salesPeriod)}</span>}
          {focus && (
            <Chip selected onClick={() => changeFilters({ focus: undefined })}>
              {workdayLabels[focus]}
            </Chip>
          )}
          <Button variant="ghost" onClick={reset}>
            Сбросить фильтры
          </Button>
        </fieldset>
      ) : (
        <div className="r6-segment">
          <Chip selected={tab === "active"} onClick={() => changeFilters({ tab: "active", debt: undefined })}>
            В работе{countsPage ? ` · ${countsPage.active}` : ""}
          </Chip>
          <Chip selected={tab === "completed"} onClick={() => changeFilters({ tab: "completed" })}>
            Завершённые
          </Chip>
        </div>
      )}
      {day && list.data && (
        <WorkdayDays
          day={day}
          today={shopDateTime(Date.now(), list.data.timeZone).date}
          select={(nextDay) => changeFilters({ day: nextDay })}
          calendar={() =>
            void navigate({
              to: "/seller/workday/calendar",
              search: { store, day, month: day.slice(0, 7), purpose: "orders", back: location.href },
            })
          }
        />
      )}
      <div className="r6-search">
        <input
          type="search"
          aria-label="Номер, имя или телефон"
          placeholder="Номер, имя или телефон"
          value={search}
          onChange={(e) => changeSearch(e.target.value)}
        />
        <IconButton
          background="card"
          aria-label="Фильтры"
          badge={method || regular ? 1 : undefined}
          onClick={() => setFilter(method ?? "all")}
        >
          <SlidersHorizontal size={20} aria-hidden="true" />
        </IconButton>
      </div>
      {money && tab === "completed" && (
        <Checkbox
          label="Только с долгом"
          checked={!!debt}
          onChange={(e) => changeFilters({ debt: e.target.checked ? "1" : undefined })}
        />
      )}
      {!scoped && tab === "active" && (
        <OrderStageChips chip={chip} counts={counts} select={(stage) => changeFilters({ chip: stage })} />
      )}
      {regular && (
        <div>
          <Chip selected onClick={() => changeFilters({ regular: undefined })}>
            Регулярные ×
          </Chip>
        </div>
      )}
      {mutation.error && <p role="alert">{mutation.error.message}</p>}
      <QueryBoundary query={list} template="list">
        {(page) => {
          const orders = page.extra ? [...page.orders, ...page.extra.orders] : page.orders;
          const cursor = (page.extra ?? page).cursor;
          const moreError = more.variables === cursor ? more.error?.message : undefined;
          const groups =
            !scoped && tab === "active"
              ? activeOrderGroups(orders, page.timeZone, now)
              : groupOrders(orders, tab, page.timeZone);
          return (
            <>
              {!orders.length && (
                <OrderListEmpty
                  search={!!settled}
                  filters={!!(method || debt || focus || regular || chip)}
                  day={!!day}
                  tab={tab}
                  scoped={scoped}
                  clear={() => changeSearch("")}
                  reset={reset}
                />
              )}
              <OrderListGroups
                groups={groups}
                active={!scoped && tab === "active"}
                tab={tab}
                timeZone={page.timeZone}
                money={money}
                hidden={location.search.overdue === "hide"}
                toggleOverdue={() =>
                  changeFilters({ overdue: location.search.overdue === "hide" ? undefined : "hide" }, false)
                }
                pendingNumber={mutation.isPending ? mutation.variables?.number : undefined}
                open={open}
                next={next}
                now={now}
              />
              {moreError && <p role="alert">{moreError}</p>}
              {cursor && (
                <Button
                  full
                  variant="secondary"
                  loading={more.isPending && more.variables === cursor}
                  onClick={() => more.mutate(cursor)}
                >
                  {moreError ? "Повторить" : "Показать ещё"}
                </Button>
              )}
            </>
          );
        }}
      </QueryBoundary>
      {filter && (
        <OrderFilterSheet
          regular={!!regular}
          value={filter}
          setValue={setFilter}
          apply={(method, regular) => changeFilters({ method, regular: regular ? "1" : undefined })}
          reset={reset}
        />
      )}
    </div>
  );
}
