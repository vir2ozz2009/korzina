import {
  ArrowDownLeft,
  Bell,
  ChevronRight,
  CircleCheck,
  Clock3,
  MessageCircle,
  ReceiptText,
  Wallet,
} from "lucide-react";
import type { SellerWorkday, WorkdayFocus } from "../../../../shared/contracts/workday";
import { formatMinor } from "../../../../shared/money";
import { CountBadge } from "../../../../ui/CountBadge";
import { IconSquare } from "../../../../ui/IconSquare";
import type { useChatBadge } from "../../../order-chat";
import type { useSellerWorkday } from "../../orders-api";
import { LocalState } from "./HomeLocalState";
import type { OpenHomeOrders } from "./home-types";
export function HomeActions({
  data,
  money,
  orders,
  chat,
  work,
  badge,
  openOrders,
  openChat,
  openRefund,
}: {
  data?: SellerWorkday;
  money: boolean;
  orders: boolean;
  chat: boolean;
  work: ReturnType<typeof useSellerWorkday>;
  badge: ReturnType<typeof useChatBadge>;
  openOrders: OpenHomeOrders;
  openChat: () => void;
  openRefund: () => void;
}) {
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
  return (
    <section className="sh-urgent rounded-xl bg-card p-1.5 [&>h2]:mx-2.5 [&>h2]:my-0.5 has-[.sh-quiet]:py-1">
      {hasActions && <h2 className="text-title-3">Требуют действия</h2>}
      {actions
        .filter((a) => a.count > 0)
        .map(({ key, count, tone, Icon, label }) => (
          <button
            type="button"
            key={key}
            className={`sh-action-row flex min-h-11 w-full items-center gap-3 px-2.5 py-0.5 text-left [&>svg]:shrink-0 [&>svg]:text-muted-foreground ${key === "refund" ? "is-refund grid grid-cols-[2.5rem_minmax(0,1fr)_1.75rem_1.25rem] gap-x-3 gap-y-0 [&>.sh-icon-square]:col-start-1 [&>.sh-icon-square]:row-span-2 [&>.sh-action-copy]:contents [&>.sh-action-copy>span:first-child]:col-start-2 [&>.sh-action-copy>span:first-child]:row-start-1 [&>.sh-action-copy>span:last-child]:col-start-2 [&>.sh-action-copy>span:last-child]:col-end-5 [&>.sh-action-copy>span:last-child]:row-start-2 [&>.sh-action-copy>span:last-child]:whitespace-nowrap [&>.sh-action-copy>span:last-child]:wrap-normal [&>.sh-count]:col-start-3 [&>.sh-count]:row-start-1 [&>svg]:col-start-4 [&>svg]:row-start-1 max-[23.4375rem]:gap-x-2" : ""}`}
            aria-label={`${label}: ${count}${key === "refund" ? `. ${refundFull}` : ""}`}
            onClick={() =>
              key === "chat"
                ? openChat()
                : key === "refund"
                  ? openRefund()
                  : openOrders(key === "accept" ? data?.day : undefined, key as WorkdayFocus)
            }
          >
            <IconSquare tone="plain">
              <Icon size={20} />
            </IconSquare>
            <span className="sh-action-copy flex min-w-0 flex-1 flex-col [&>span]:wrap-anywhere">
              <span className="text-body-lg">{label}</span>
              {key === "refund" && <span className="text-caption text-muted-foreground">{refundDescription}</span>}
            </span>
            <CountBadge count={count} tone={tone as "solid" | "soft" | "warning" | "danger"} />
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
        <div className="sh-quiet flex min-h-11 items-center gap-2.5 px-2.5 py-1.5 [&_svg]:text-status-success-foreground text-label">
          <CircleCheck size={20} />
          Срочных дел нет
        </div>
      )}
    </section>
  );
}
