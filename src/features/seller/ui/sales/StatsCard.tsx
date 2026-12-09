import { Link, useRouterState } from "@tanstack/react-router";
import { ChartNoAxesColumn, ChevronRight } from "lucide-react";
import { sellerHistory } from "../../../../app/shell/tab-history";
import { calendarDate } from "../../../../shared/datetime";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { RevenueBars } from "../../../../ui/RevenueBars";
import { SkeletonText } from "../../../../ui/SkeletonText";
import { noSalesAccess, type SalesSession, useSalesDays, useSalesSummary } from "../../sales-api";
import { periodLabel } from "./dates";

export function StatsCard({ session }: { session: SalesSession }) {
  const query = useSalesSummary(session);
  const href = useRouterState({ select: (state) => state.location.href });
  const data = query.data;
  const days = useSalesDays(
    session,
    data?.period ?? { from: "1970-01-01", to: "1970-01-07" },
    !!data && !noSalesAccess(query.error),
  );
  const chart =
    data &&
    data.revenueMinor !== null &&
    !days.isError &&
    days.data?.currency === data.currency &&
    days.data.rows.length === 7 &&
    days.data.rows.every(
      (r, i) => r.from === calendarDate(data.period.from, i) && r.to === r.from && r.revenueMinor !== null,
    ) &&
    calendarDate(data.period.from, 6) === data.period.to
      ? days.data.rows.map((r) => ({ day: r.from, value: r.revenueMinor ?? 0 }))
      : undefined;
  if (noSalesAccess(query.error)) return null;
  return (
    <Card className="sh-sales relative space-y-0!">
      <Link
        to="/seller/statistics"
        search={(previous) => ({ shop: previous.shop, store: session.store, ...data?.period })}
        onClick={() => sellerHistory.savePosition(href, window.scrollY)}
        className="flex min-h-6 items-center gap-2 rounded-md font-semibold text-title-3 after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-primary"
      >
        <ChartNoAxesColumn size={20} className="text-primary-text" aria-hidden="true" />
        Статистика
        <ChevronRight size={20} className="ml-auto" aria-hidden="true" />
      </Link>
      <p className="mt-2 text-small text-muted-foreground">Выручка за 7 дней</p>
      {data ? (
        <>
          <div className="sh-sales-data">
            <div>
              <p className="text-title-2 tabular-nums">
                {data.revenueMinor === null ? "—" : formatMinor(data.revenueMinor, data.currency)}
              </p>
              <p className="text-small text-muted-foreground">{periodLabel(data.period)}</p>
            </div>
            {chart && <RevenueBars rows={chart} currency={data.currency} />}
          </div>
          {data.incomplete && <p className="text-small text-muted-foreground">Данные за период неполные</p>}
        </>
      ) : query.isError ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-small text-muted-foreground" role="status">
            Не удалось загрузить выручку
          </p>
          <Button variant="ghost" className="relative z-10" onClick={() => void query.refetch()}>
            Повторить
          </Button>
        </div>
      ) : (
        <div aria-busy="true">
          <SkeletonText size="title" short />
        </div>
      )}
    </Card>
  );
}
