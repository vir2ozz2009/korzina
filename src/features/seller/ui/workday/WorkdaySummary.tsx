import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ArrowDownLeft,
  Bell,
  CalendarDays,
  ChevronRight,
  CircleCheck,
  Clock3,
  MessageCircle,
  Package,
  Pause,
  ReceiptText,
  Share,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { openCabinetStorefront } from "../../../../app/cabinet-storefront";
import { sellerHistory } from "../../../../app/shell/tab-history";
import type { WorkdayFocus } from "../../../../shared/contracts/workday";
import { defaultShopTimeZone, shopDateTime } from "../../../../shared/datetime";
import { errorKind } from "../../../../shared/http-error";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { IconButton } from "../../../../ui/IconButton";
import { IconSquare } from "../../../../ui/IconSquare";
import { ListItem } from "../../../../ui/ListItem";
import { StatTile } from "../../../../ui/StatTile";
import { StatusPill } from "../../../../ui/StatusPill";
import { useChatBadge } from "../../../order-chat";
import type { useCabinet } from "../../api";
import { useStockSummary } from "../../catalog-api";
import { useSellerPacking, useSellerWorkday } from "../../orders-api";
import { LaunchReadiness } from "../LaunchReadiness";
import { ShareLinkField } from "../ShareLinkField";
import { StatsCard } from "../sales/StatsCard";
import { ReceivingPause, useReceivingPause } from "../settings/PauseCard";
import { useShareLink } from "../useShareLink";
import { PackingCarousel, useVisibleClock } from "./PackingCarousel";
import { orderCount, workdayLabels } from "./workday-ui";
import "./SellerHome.css";

type Shop = NonNullable<NonNullable<ReturnType<typeof useCabinet>["data"]>["current"]>;
export function WorkdaySummary({ shop, account }: { shop: Shop; account: string }) {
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
  const receiving = useReceivingPause(store, active && settings, account);
  const { share, manualUrl } = useShareLink();
  const navigate = useNavigate(),
    location = useRouterState({ select: (s) => s.location });
  const receipt = useRef<HTMLDivElement>(null);
  const date = useRef(today);
  useEffect(() => {
    if (date.current === today) return;
    date.current = today;
    if (active && orders) void work.refetch();
    if (active && settings) void receiving.query.refetch();
  }, [today, active, orders, settings, work.refetch, receiving.query.refetch]);
  const data = active && orders && errorKind(work.error) !== "access" ? work.data : undefined;
  const state = active && settings ? receiving.data : undefined;
  const paused = state?.methods.filter((m) => m.pause) ?? [];
  const ordinary =
    !!state &&
    !receiving.query.isError &&
    !state.adminPaused &&
    state.methods.length > 0 &&
    paused.length === 0 &&
    !receiving.save.error;
  const fullReceiving = active && settings && !ordinary;
  const topResume = !!state && !receiving.query.isError && state.canWrite && !state.adminPaused && paused.length > 0;
  const methodName = (m: string) => (m === "delivery" ? "Доставка" : "Самовывоз");
  const pauseLabel =
    paused.length > 1
      ? "Пауза"
      : paused[0]
        ? `${methodName(paused[0].method)} на паузе${paused[0].pause?.until ? ` до ${shopDateTime(paused[0].pause.until, state?.timeZone || "UTC").time}` : ""}`
        : "";
  const status = !active
    ? "Черновик"
    : state?.adminPaused
      ? "Остановлено администратором"
      : paused.length
        ? pauseLabel
        : shop.status === "paused"
          ? "Пауза"
          : "Открыт";
  const warning = active && (state?.adminPaused || paused.length > 0 || shop.status === "paused");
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
  const refund = money ? data?.refund : undefined;
  const amount = (value: number) => formatMinor(value, data?.currency || "VND");
  const refundDescription = refund
    ? `${amount(refund.totalMinor)} · ${refund.detailsNeededCount ? "нужны реквизиты" : refund.cashCount === refund.count ? "наличными" : "реквизиты есть"}`
    : "";
  const refundFull = refund
    ? [
        amount(refund.totalMinor),
        refund.detailsReadyCount ? `реквизиты: ${refund.detailsReadyCount} получены` : "",
        refund.detailsNeededCount ? `${refund.detailsNeededCount} нужны` : "",
        refund.cashCount ? `${refund.cashCount} наличными` : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const actions = [
    { key: "accept", count: data?.actions.accept ?? 0, tone: "solid", Icon: Bell, label: "Принять" },
    {
      key: "chat",
      count: chat && !badge.isError ? (badge.data?.count ?? 0) : 0,
      tone: "soft",
      Icon: MessageCircle,
      label: "Ответить покупателям",
    },
    {
      key: "receipt",
      count: money ? (data?.actions.receipt ?? 0) : 0,
      tone: "warning",
      Icon: ReceiptText,
      label: "Проверить чек",
    },
    {
      key: "payment",
      count: money ? (data?.actions.payment ?? 0) : 0,
      tone: "warning",
      Icon: Wallet,
      label: "Решить по оплате",
    },
    { key: "refund", count: refund?.count ?? 0, tone: "danger", Icon: ArrowDownLeft, label: "Вернуть деньги" },
    { key: "overdue", count: data?.actions.overdue ?? 0, tone: "danger", Icon: Clock3, label: "Просроченные" },
  ];
  const hasActions = actions.some((a) => a.count > 0);
  const stockData = active && products && errorKind(stock.error) !== "access" ? stock.data : undefined;
  const utility =
    (active &&
      (ordinary ||
        (products &&
          (stock.isPending ||
            stock.isError ||
            (stockData?.lowStockCount ?? 0) + (stockData?.outOfStockCount ?? 0) > 0)) ||
        (money && !!data?.debtMinor))) ||
    orders ||
    shop.role === "owner";
  return (
    <div className="sh-home-content">
      {!active && shop.permissions.includes("publish") && <LaunchReadiness store={store} />}
      <Card className={`sh-store sh-store-v13 ${warning ? "is-warning" : ""}`}>
        <div className="sh-store-main">
          <span className="sh-logo" aria-hidden="true">
            {shop.name[0]}
          </span>
          <div className="sh-store-copy">
            <div className="sh-store-title">
              <h2 className="text-title-2" title={shop.name}>
                {shop.name}
              </h2>
              {!topResume && (
                <StatusPill tone={!active ? "neutral" : warning ? "warning" : "success"}>{status}</StatusPill>
              )}
            </div>
            <button
              type="button"
              className="sh-url text-caption"
              title={shop.storefrontUrl}
              aria-label={`Открыть витрину как покупатель: ${shop.storefrontUrl}`}
              onClick={() => openCabinetStorefront(store)}
            >
              {shop.storefrontUrl.replace(/^https?:\/\//u, "")}
              <ChevronRight size={14} />
            </button>
            {!active && <p className="text-small text-muted-foreground">Витрина пока закрыта</p>}
          </div>
          <IconButton
            aria-label="Поделиться ссылкой на витрину"
            className="sh-share-button"
            onClick={() => void share(shop.storefrontUrl)}
          >
            <Share size={20} />
          </IconButton>
        </div>
        {topResume && (
          <div className="sh-top-pause">
            <p className="text-caption">
              <Pause size={16} />
              {pauseLabel}
            </p>
            <Button
              variant="inverse"
              disabled={receiving.save.isPending}
              onClick={() => {
                if (paused.length === 1) receiving.resume(paused[0].method);
                else {
                  receipt.current?.scrollIntoView({
                    block: "start",
                    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
                  });
                  receipt.current?.focus({ preventScroll: true });
                }
              }}
            >
              {paused.length > 1 ? "Открыть приём" : receiving.save.isPending ? "Сохраняем…" : "Возобновить"}
            </Button>
          </div>
        )}
        {manualUrl === shop.storefrontUrl && <ShareLinkField url={shop.storefrontUrl} />}
        {receiving.save.error && topResume && (
          <p className="sh-error text-small" role="alert">
            {receiving.save.error.message}
          </p>
        )}
      </Card>
      {active && (orders || chat) && (
        <section className="sh-urgent">
          {hasActions && <h2 className="text-title-3">Требуют действия</h2>}
          {actions
            .filter((a) => a.count > 0)
            .map(({ key, count, tone, Icon, label }) => (
              <button
                type="button"
                key={key}
                className={`sh-action-row ${key === "refund" ? "is-refund" : ""}`}
                aria-label={`${label}: ${count}${key === "refund" ? `. ${refundFull}` : ""}`}
                onClick={() =>
                  key === "chat"
                    ? go(() => void navigate({ to: "/seller/inbox", search: { store } }))
                    : key === "refund"
                      ? go(() => void navigate({ to: "/seller/money/tasks", search: { store, group: "refund" } }))
                      : openOrders(key === "accept" ? data?.day : undefined, key as WorkdayFocus)
                }
              >
                <IconSquare tone="plain">
                  <Icon size={20} />
                </IconSquare>
                <span className="sh-action-copy">
                  <span className="text-body-lg">{label}</span>
                  {key === "refund" && <span className="text-caption text-muted-foreground">{refundDescription}</span>}
                </span>
                <span className={`sh-count sh-count-${tone}`} aria-hidden="true">
                  {count > 99 ? "99+" : count}
                </span>
                <ChevronRight size={20} />
              </button>
            ))}
          {orders && (work.isError || !data) && (
            <LocalState loading={work.isPending} label="рабочий день" retry={() => void work.refetch()} />
          )}
          {chat && (badge.isError || !badge.data) && (
            <LocalState loading={badge.isPending} label="сообщения" retry={() => void badge.refetch()} />
          )}
          {!hasActions && (!orders || (!!data && !work.isError)) && (!chat || (!!badge.data && !badge.isError)) && (
            <div className="sh-quiet text-label">
              <CircleCheck size={20} />
              Срочных дел нет
            </div>
          )}
        </section>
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
      {data && (
        <Card className="sh-today sh-today-v13">
          <div className="sh-section-header">
            <button type="button" className="text-title-3" onClick={() => openOrders(data.day)}>
              Сегодня · {orderCount(data.count)}
            </button>
            <button
              type="button"
              className="sh-calendar text-label"
              onClick={() =>
                go(
                  () =>
                    void navigate({
                      to: "/seller/workday/calendar",
                      search: { store, day: data.day, month: data.day.slice(0, 7), back: location.href },
                    }),
                )
              }
            >
              <CalendarDays size={18} />
              Календарь
            </button>
          </div>
          <div className="sh-stage-grid">
            {(["placed", "accepted", "ready", "handed"] as const).map((stage) => (
              <StatTile
                key={stage}
                label={workdayLabels[stage]}
                count={data.stages[stage]}
                onClick={() => openOrders(data.day, stage)}
              />
            ))}
          </div>
          {money && data.totalMinor !== undefined && (
            <button type="button" className="sh-day-sum text-caption" onClick={() => openOrders(data.day)}>
              <span>Сумма заказов дня</span>
              <b>{amount(data.totalMinor)} ›</b>
            </button>
          )}
        </Card>
      )}
      {fullReceiving && (
        <div ref={receipt} tabIndex={-1} className="sh-receiving">
          <ReceivingPause state={receiving} />
        </div>
      )}
      {utility && (
        <div className="sh-utility-list">
          {active && ordinary && <ReceivingPause state={receiving} compact />}
          {active &&
            products &&
            (stock.isError || !stockData ? (
              <LocalState loading={stock.isPending} label="остатки" retry={() => void stock.refetch()} />
            ) : (
              stockData.lowStockCount + stockData.outOfStockCount > 0 && (
                <div className="sh-row-wrap sh-stock">
                  <ListItem
                    size="lg"
                    title="Остатки"
                    icon={
                      <IconSquare tone="plain">
                        <Package size={20} />
                      </IconSquare>
                    }
                    description={[
                      stockData.lowStockCount ? `${stockData.lowStockCount} заканчиваются` : "",
                      stockData.outOfStockCount ? `${stockData.outOfStockCount} нет в наличии` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    onClick={() =>
                      go(
                        () =>
                          void navigate({
                            href: `/seller/products?${new URLSearchParams({ store, filter: stockData.outOfStockCount ? "out_of_stock" : "low_stock" })}`,
                          }),
                      )
                    }
                  />
                </div>
              )
            ))}
          {money && !!data?.debtMinor && (
            <div className="sh-row-wrap sh-debt">
              <ListItem
                size="lg"
                title="Долги клиентов"
                icon={
                  <IconSquare tone="plain">
                    <Wallet size={20} />
                  </IconSquare>
                }
                value={
                  <>
                    <b className="text-body-lg tabular-nums">{amount(data.debtMinor)}</b>
                    <ChevronRight size={20} />
                  </>
                }
                onClick={() => openOrders(undefined, "debt")}
              />
            </div>
          )}
          {(orders || shop.role === "owner") && (
            <div className="sh-row-wrap sh-customers">
              <ListItem
                size="lg"
                title="Покупатели"
                icon={
                  <IconSquare tone="plain">
                    <Users size={20} />
                  </IconSquare>
                }
                description="Список, контакты и история покупок"
                onClick={() => go(() => void navigate({ to: "/seller/customers", search: { store } }))}
              />
            </div>
          )}
        </div>
      )}
      {money && <StatsCard session={{ store, account }} />}
    </div>
  );
}
function LocalState({ loading, label, retry }: { loading: boolean; label: string; retry: () => void }) {
  return (
    <div className="sh-local-state">
      {loading ? (
        <div role="status" className="sh-skeleton" aria-label={`Загружаем ${label}`} />
      ) : (
        <>
          <p className="text-caption" role="alert">
            Не удалось загрузить {label}
          </p>
          <Button variant="ghost" onClick={retry}>
            Повторить
          </Button>
        </>
      )}
    </div>
  );
}
