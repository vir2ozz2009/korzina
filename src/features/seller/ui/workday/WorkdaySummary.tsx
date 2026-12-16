import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { sellerHistory } from "../../../../app/shell/tab-history";
import type { WorkdayFocus } from "../../../../shared/contracts/workday";
import { defaultShopTimeZone, shopDateTime } from "../../../../shared/datetime";
import { errorKind } from "../../../../shared/http-error";
import { useChatBadge } from "../../../order-chat";
import { useStockSummary } from "../../catalog-api";
import { useSellerPacking, useSellerWorkday } from "../../orders-api";
import { LaunchReadiness } from "../LaunchReadiness";
import { StatsCard } from "../sales/StatsCard";
import { ReceivingPause, useReceivingPause } from "../settings/PauseCard";
import { HomeActions } from "./HomeActions";
import { HomeStore } from "./HomeStore";
import { HomeToday } from "./HomeToday";
import { HomeUtility } from "./HomeUtility";
import type { HomeShop } from "./home-types";
import { PackingCarousel, useVisibleClock } from "./PackingCarousel";
import { WorkdayStockNotes } from "./WorkdayStockNotes";
export function WorkdaySummary({ shop, account }: { shop: HomeShop; account: string }) {
  const store = shop.slug,
    active = shop.status !== "draft";
  const orders = shop.permissions.includes("orders"),
    money = shop.role === "owner" || shop.permissions.includes("payments"),
    chat = shop.permissions.includes("chat"),
    assembly = orders && shop.permissions.includes("assembly"),
    products = shop.role === "owner" || shop.permissions.includes("products"),
    settings = !shop.teamRole || shop.permissions.includes("shop_settings");
  const now = useVisibleClock(),
    today = shopDateTime(now, shop.timeZone || defaultShopTimeZone).date;
  const work = useSellerWorkday(store, money, active && orders, account);
  const packing = useSellerPacking(store, today, active && assembly, account);
  const stock = useStockSummary(store, active && products, account);
  const badge = useChatBadge(active && chat ? store : "");
  const pause = useReceivingPause(store, active && settings, account);
  const receiving =
    shop.status === "paused" ? { ...pause, data: pause.data && { ...pause.data, adminPaused: true } } : pause;
  const navigate = useNavigate(),
    location = useRouterState({ select: (s) => s.location });
  const receipt = useRef<HTMLDivElement>(null);
  const zone = shop.timeZone || defaultShopTimeZone;
  const clock = useRef({ today, zone });
  useEffect(() => {
    if (clock.current.today === today && clock.current.zone === zone) return;
    const sameDay = clock.current.today === today;
    clock.current = { today, zone };
    if (active && orders) void work.refetch();
    if (active && assembly && sameDay) void packing.refetch();
    if (active && settings) void receiving.query.refetch();
  }, [today, zone, active, orders, assembly, settings, work.refetch, packing.refetch, receiving.query.refetch]);
  const data = active && orders && errorKind(work.error) !== "access" ? work.data : undefined;
  const state = active && settings ? receiving.data : undefined;
  const ordinary =
    !!state &&
    !receiving.query.isError &&
    !state.adminPaused &&
    state.methods.length > 0 &&
    state.methods.every((m) => !m.pause) &&
    !receiving.save.error;
  const fullReceiving = active && settings && !ordinary;
  function go(action: () => void) {
    sellerHistory.savePosition(location.href, window.scrollY);
    action();
  }
  const openOrders = (day?: string, focus?: WorkdayFocus) =>
    go(() => void navigate({ to: "/seller/orders", search: { store, day, focus, back: location.href } }));
  const openPacking = (windowId?: string, forcePast?: boolean) =>
    go(
      () =>
        void navigate({
          to: "/seller/workday/packing",
          search: {
            store,
            day: packing.data?.day ?? today,
            view: "time",
            window: windowId,
            past: forcePast ? "show" : undefined,
            back: location.href,
          },
        }),
    );
  return (
    <div className="sh-home-content flex flex-col gap-2 px-3 pt-3 pb-3">
      {!active && shop.permissions.includes("publish") && <LaunchReadiness store={store} />}
      <HomeStore shop={shop} receiving={receiving} receipt={receipt} />
      {active && (orders || chat) && (
        <HomeActions
          data={data}
          money={money}
          orders={orders}
          chat={chat}
          work={work}
          badge={badge}
          openOrders={openOrders}
          openChat={() => go(() => void navigate({ to: "/seller/inbox", search: { store } }))}
          openRefund={() => go(() => void navigate({ to: "/seller/money/tasks", search: { store, group: "refund" } }))}
        />
      )}
      {active && assembly && (
        <PackingCarousel
          data={errorKind(packing.error) === "access" ? undefined : packing.data}
          pending={packing.isPending}
          error={packing.isError}
          retry={() => void packing.refetch()}
          onOpen={openPacking}
        />
      )}
      {data && <HomeToday data={data} money={money} store={store} go={go} openOrders={openOrders} />}
      {fullReceiving && (
        <div ref={receipt} tabIndex={-1} className="sh-receiving scroll-mt-(--screen-header-height)">
          <ReceivingPause state={receiving} />
        </div>
      )}
      <WorkdayStockNotes notes={data?.stockNotes} store={store} />
      <HomeUtility
        shop={shop}
        active={active}
        orders={orders}
        money={money}
        products={products}
        ordinary={ordinary}
        receiving={receiving}
        stock={stock}
        data={data}
        go={go}
        openOrders={openOrders}
      />
      {money && <StatsCard session={{ store, account }} />}
    </div>
  );
}
