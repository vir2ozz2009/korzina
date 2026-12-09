import { useNavigate, useRouterState } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import type { SellerWorkday } from "../../../../shared/contracts/workday";
import { formatMinor } from "../../../../shared/money";
import { Card } from "../../../../ui/Card";
import { StatTile } from "../../../../ui/StatTile";
import type { HomeGo, OpenHomeOrders } from "./home-types";
import { orderCount, workdayLabels } from "./workday-ui";
export function HomeToday({
  data,
  money,
  store,
  go,
  openOrders,
}: {
  data: SellerWorkday;
  money: boolean;
  store: string;
  go: HomeGo;
  openOrders: OpenHomeOrders;
}) {
  const navigate = useNavigate(),
    location = useRouterState({ select: (s) => s.location });
  const amount = (n: number) => formatMinor(n, data.currency || "VND");
  return (
    <Card className="sh-today p-3! [&_.sh-section-header]:flex-wrap [&_.sh-section-header]:gap-1 [&_.sh-section-header>button:first-child]:min-h-11 [&_.sh-section-header>button:first-child]:text-left sh-today-v13 flex flex-col gap-2 pb-2! [&>*]:my-0!">
      <div className="sh-section-header flex min-h-7 w-full items-center justify-between gap-2 text-left">
        <button type="button" className="text-title-3" onClick={() => openOrders(data.day)}>
          Сегодня · {orderCount(data.count)}
        </button>
        <button
          type="button"
          className="sh-calendar flex min-h-11 items-center gap-1.5 text-primary-strong text-label"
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
      <div className="sh-stage-grid grid grid-cols-2 gap-2">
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
        <button
          type="button"
          className="sh-day-sum flex min-h-11 w-full items-center justify-between gap-2 text-left [&>span]:text-muted-foreground [&>b]:text-right [&>b]:wrap-anywhere text-caption"
          onClick={() => openOrders(data.day)}
        >
          <span>Сумма заказов дня</span>
          <b>{amount(data.totalMinor)} ›</b>
        </button>
      )}
    </Card>
  );
}
