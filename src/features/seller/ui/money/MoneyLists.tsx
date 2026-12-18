import { ArrowDownLeft, ArrowUpRight, List, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import type { SellerMoneyTask } from "../../../../shared/contracts/seller-money";
import type { SalesPeriod } from "../../../../shared/contracts/seller-sales";
import { defaultShopTimeZone, formatShopDate, shopDateTime } from "../../../../shared/datetime";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { EmptyState } from "../../../../ui/EmptyState";
import { SearchField } from "../../../../ui/SearchField";
import { useMoneyOperations, useMoneyTasks } from "../../money-api";
import { Row, Section } from "../SellerSections";
import { isMoneyForbidden, MoneyAccessRestricted } from "./MoneyAccessRestricted";
import { methods } from "./MoneyOverview";

type Session = { store: string; account: string; timeZone?: string };
export function MoneyTasks({
  session,
  group,
  open,
}: {
  session: Session;
  group: SellerMoneyTask["kind"];
  open: (number: number, receipt?: boolean) => void;
}) {
  const query = useMoneyTasks(session, group);
  if (isMoneyForbidden(query.error)) return <MoneyAccessRestricted />;
  return (
    <QueryBoundary query={query} template="list">
      {({ pages }) => (
        <div className="smm-tasks space-y-3">
          {!pages[0]?.rows.length && <EmptyState title="Финансовых задач нет" icon={<Wallet size={36} />} />}
          {!!pages[0]?.rows.length && (
            <Section>
              {pages.flatMap(({ rows, currency }) =>
                rows.map((task) => (
                  <Row
                    key={task.id}
                    title={`Заказ №${task.number}`}
                    subtitle={`${taskStatus(task)} · ${`${formatShopDate(task.at, session.timeZone ?? defaultShopTimeZone, "long")}, ${shopDateTime(task.at, session.timeZone ?? defaultShopTimeZone).time}`}`}
                    value={formatMinor(task.amountMinor, currency)}
                    onClick={() => open(task.number, task.kind === "review")}
                  />
                )),
              )}
            </Section>
          )}
          {query.hasNextPage && (
            <Button
              full
              variant="secondary"
              loading={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {query.isFetchNextPageError ? "Повторить" : "Показать ещё"}
            </Button>
          )}
        </div>
      )}
    </QueryBoundary>
  );
}

function taskStatus(task: SellerMoneyTask) {
  if (task.kind === "review") return "Проверить чек";
  if (task.kind === "topUp") return "Ждём перевод покупателя";
  return task.detailsReady ? "Реквизиты получены" : task.needsSeller ? "Готов к выплате" : "Ждём реквизиты покупателя";
}

export function MoneyOperations({
  session,
  period,
  choosePeriod,
  method,
  term,
  search,
  open,
}: {
  session: Session;
  period: Partial<SalesPeriod>;
  choosePeriod: ReactNode;
  method?: keyof typeof methods;
  term: string;
  search: (value: string) => void;
  open: (number: number) => void;
}) {
  const query = useMoneyOperations(session, { ...period, method, search: term.trim() });
  if (isMoneyForbidden(query.error)) return <MoneyAccessRestricted />;
  return (
    <div className="smm-operations space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {choosePeriod}
        {method && <p className="text-caption text-muted-foreground">Поступления · {methods[method]}</p>}
      </div>
      <search>
        <SearchField label="Номер заказа или точная сумма" value={term} onChange={search} maxLength={40} />
      </search>
      <QueryBoundary query={query} template="list">
        {({ pages }) => (
          <div>
            {!pages[0]?.rows.length && (
              <EmptyState title={term ? "Ничего не найдено" : "Операций нет"} icon={<List size={36} />} />
            )}
            {operationDays(pages, session.timeZone ?? defaultShopTimeZone).map(({ day, title, rows }) => (
              <section key={day}>
                <h2 className="smm-day text-title-3">{title}</h2>
                <Section>
                  {rows.map(({ row, currency }) => {
                    const received = row.kind === "received";
                    return (
                      <Row
                        key={row.id}
                        title={received ? "Поступление" : "Возврат"}
                        subtitle={`Заказ №${row.number} · ${new Intl.DateTimeFormat("ru-RU", { timeZone: session.timeZone ?? defaultShopTimeZone, hour: "2-digit", minute: "2-digit" }).format(row.at)}`}
                        Icon={received ? ArrowUpRight : ArrowDownLeft}
                        tone={received ? "success" : "neutral"}
                        value={
                          <strong className={received ? "text-status-success-foreground" : ""}>
                            {row.amountMinor === null ? (
                              "—"
                            ) : (
                              <>
                                {received ? "+" : "−"}
                                {formatMinor(row.amountMinor, currency)}
                              </>
                            )}
                          </strong>
                        }
                        onClick={() => open(row.number)}
                      />
                    );
                  })}
                </Section>
              </section>
            ))}
            {query.hasNextPage && (
              <Button
                className="mt-3"
                full
                variant="secondary"
                loading={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {query.isFetchNextPageError ? "Повторить" : "Показать ещё"}
              </Button>
            )}
          </div>
        )}
      </QueryBoundary>
    </div>
  );
}

// Combine page boundaries without sorting or repeating a local-day heading.
function operationDays(
  pages: { rows: import("../../../../shared/contracts/seller-money").SellerMoneyOperation[]; currency: string }[],
  timeZone: string,
) {
  const result: {
    day: string;
    title: string;
    rows: { row: import("../../../../shared/contracts/seller-money").SellerMoneyOperation; currency: string }[];
  }[] = [];
  for (const page of pages)
    for (const row of page.rows) {
      const day = shopDateTime(row.at, timeZone).date;
      const last = result.at(-1);
      if (last?.day === day) last.rows.push({ row, currency: page.currency });
      else
        result.push({
          day,
          title: formatShopDate(row.at, timeZone, "long"),
          rows: [{ row, currency: page.currency }],
        });
    }
  return result;
}
