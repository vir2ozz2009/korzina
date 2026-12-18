import { ArrowDownLeft, Banknote, ChevronDown, Clock3, CreditCard, FileCheck2, List, Wallet } from "lucide-react";
import { type ReactNode, useState } from "react";
import { QueryBoundary, type QueryResult } from "../../../../app/shell/QueryBoundary";
import type { SellerMoneyOverview, SellerMoneyTask } from "../../../../shared/contracts/seller-money";
import { errorKind } from "../../../../shared/http-error";
import { formatMinor } from "../../../../shared/money";
import { StatTile } from "../../../../ui/StatTile";
import { Row, Section } from "../SellerSections";
import { isMoneyForbidden, MoneyAccessRestricted } from "./MoneyAccessRestricted";
export const methods = { transfer: "Переводом", cash: "Наличными", unknown: "Способ не указан" } as const;
export const groups = [
  ["review", "Проверить чеки", FileCheck2],
  ["refund", "Вернуть покупателям", ArrowDownLeft],
  ["topUp", "Ждём покупателя", Clock3],
] as const;
export function MoneyOverview({
  query,
  choosePeriod,
  tasks,
  operations,
}: {
  query: QueryResult<SellerMoneyOverview>;
  choosePeriod: ReactNode;
  tasks: (group: SellerMoneyTask["kind"]) => void;
  operations: (method?: keyof typeof methods) => void;
}) {
  if (isMoneyForbidden(query.error)) return <MoneyAccessRestricted />;
  const allowed = errorKind(query.error) !== "access";
  return (
    <div className="smm-money space-y-3">
      {allowed && query.data && (
        <Section title="Задачи">
          {groups.map(([group, title, Icon], i) => (
            <Row
              key={group}
              title={title}
              Icon={Icon}
              tone={i === 2 ? "neutral" : "primary"}
              value={query.data?.counts[group]}
              onClick={() => tasks(group)}
            />
          ))}
        </Section>
      )}
      <Section title="За период">
        <div>{allowed && choosePeriod}</div>
        <QueryBoundary query={query} template="list">
          {(data) => <MoneyTotals data={data} operations={operations} />}
        </QueryBoundary>
      </Section>
    </div>
  );
}
function MoneyTotals({
  data,
  operations,
}: {
  data: SellerMoneyOverview;
  operations: (method?: keyof typeof methods) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <button
            type="button"
            className="smm-stat-button"
            aria-expanded={expanded}
            aria-label="Получено: показать способы"
            onClick={() => setExpanded(!expanded)}
          >
            <span className="sr-only">Получено</span>
            <StatTile
              label="Получено"
              count={data.receivedMinor === null ? "—" : formatMinor(data.receivedMinor, data.currency)}
            />
            <ChevronDown className={expanded ? "rotate-180" : ""} size={16} aria-hidden />
          </button>
          {data.receivedIncomplete && <Incomplete />}
        </div>
        <div>
          <StatTile
            label="Возвращено"
            count={data.returnedMinor === null ? "—" : formatMinor(data.returnedMinor, data.currency)}
          />
          {data.returnedIncomplete && <Incomplete />}
        </div>
      </div>
      {expanded && (
        <div className="smm-methods">
          {data.methods.length
            ? data.methods.map(({ method, amountMinor }) => (
                <Row
                  key={method}
                  title={methods[method]}
                  Icon={method === "transfer" ? CreditCard : method === "cash" ? Banknote : Wallet}
                  tone="neutral"
                  value={formatMinor(amountMinor, data.currency)}
                  onClick={() => operations(method)}
                />
              ))
            : !data.receivedIncomplete && <p className="text-meta text-muted-foreground">Поступлений за период нет</p>}
        </div>
      )}
      <Row title="Все операции" Icon={List} onClick={() => operations()} />
    </>
  );
}
function Incomplete() {
  return <p className="pt-1.5 text-small text-status-warning-foreground">Данные за период неполные</p>;
}
