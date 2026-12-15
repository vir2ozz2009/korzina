import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { CashbackStatistics } from "../../../../shared/contracts/cashback";
import { calendarDate, shopDateTime } from "../../../../shared/datetime";
import { checkResponse, errorKind } from "../../../../shared/http-error";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Input } from "../../../../ui/Input";
import { SectionHeader } from "../../../../ui/SectionHeader";
import { Sheet } from "../../../../ui/Sheet";
import { SkeletonBlock } from "../../../../ui/SkeletonBlock";
import { StatTile } from "../../../../ui/StatTile";
import { sellerSessionHeaders } from "../../api";
export function R7CashbackStatistics({ store, account, zone }: { store: string; account: string; zone: string }) {
  const client = useQueryClient();
  const [period, setPeriod] = useState("30"),
    [open, setOpen] = useState(false),
    [custom, setCustom] = useState({ from: "", through: "" });
  const today = shopDateTime(Date.now(), zone).date;
  const dates: Record<string, string> =
    period === "all"
      ? { all: "true" }
      : period === "custom"
        ? custom
        : { from: calendarDate(today, period === "7" ? -6 : -29), through: today };
  const valid = period !== "custom" || (!!custom.from && !!custom.through && custom.from <= custom.through);
  const query = useQuery({
    queryKey: ["r7-cashback-statistics", store, account, zone, dates],
    enabled: valid,
    retry: false,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    queryFn: async ({ signal }) => {
      const r = await fetch(`/api/seller/cashback/statistics?${new URLSearchParams({ store, ...dates })}`, {
        signal,
        headers: sellerSessionHeaders(),
      });
      await checkResponse(r);
      return r.json() as Promise<CashbackStatistics>;
    },
  });
  const denied = errorKind(query.error) === "access";
  useEffect(() => {
    if (denied) client.removeQueries({ queryKey: ["r7-cashback-statistics", store, account] });
  }, [client, denied, store, account]);
  return (
    <section className="r7-section">
      <SectionHeader
        title="Результаты"
        action={`${period === "all" ? "За всё время" : period === "custom" ? "Свой период" : `${period} дней`} ›`}
        onClick={() => setOpen(true)}
      />
      <Card>
        {denied ? (
          <p className="r7-muted">Доступ к результатам ограничен</p>
        ) : !valid ? (
          <p className="r7-muted">Выберите начало и окончание периода</p>
        ) : query.isError ? (
          <p className="r7-muted">
            Не удалось загрузить результаты{" "}
            <Button variant="secondary" onClick={() => void query.refetch()}>
              Повторить
            </Button>
          </p>
        ) : query.isFetching || !query.data ? (
          <SkeletonBlock className="h-36" />
        ) : (
          <div className="r7-stats">
            {[
              ["На балансах сейчас", formatMinor(query.data.balanceMinor, query.data.currency)],
              ["Начислено", formatMinor(query.data.creditedMinor, query.data.currency)],
              ["Списано", formatMinor(query.data.spentMinor, query.data.currency)],
              ["Покупателей с кэшбэком", query.data.customers],
            ].map(([label, count]) => (
              <StatTile key={label} label={String(label)} count={count} />
            ))}
          </div>
        )}
      </Card>
      <Sheet open={open} title="Период" onOpenChange={setOpen}>
        <div className="grid gap-3">
          {[
            ["7", "7 дней"],
            ["30", "30 дней"],
            ["all", "За всё время"],
            ["custom", "Свой период"],
          ].map(([id, label]) => (
            <Button
              key={id}
              variant={period === id ? "soft" : "secondary"}
              onClick={() => {
                setPeriod(id);
                if (id !== "custom") setOpen(false);
              }}
            >
              {label}
            </Button>
          ))}
          {period === "custom" && (
            <>
              <Input
                type="date"
                label="С"
                value={custom.from}
                onChange={(e) => setCustom({ ...custom, from: e.target.value })}
              />
              <Input
                type="date"
                label="По включительно"
                value={custom.through}
                onChange={(e) => setCustom({ ...custom, through: e.target.value })}
              />
              <Button disabled={!valid} onClick={() => setOpen(false)}>
                Готово
              </Button>
            </>
          )}
        </div>
      </Sheet>
    </section>
  );
}
