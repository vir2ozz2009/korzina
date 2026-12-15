import { ChevronRight } from "lucide-react";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { SectionHeader } from "../../../../ui/SectionHeader";
import { StatTile } from "../../../../ui/StatTile";
import { R7CashbackStatistics } from "./R7CashbackStatistics";
import type { R7ProgramState } from "./useR7Program";
export function R7ProgramResults({ state }: { state: R7ProgramState }) {
  const { id, pCash, pFriend, pRegular, view, store, account, zone, currency, setMore, orders } = state;
  if (!view) return null;
  return (
    <>
      {id === "cashback" && pCash.status !== "draft" && (
        <R7CashbackStatistics store={store} account={account} zone={zone} />
      )}
      {id === "friends" && view.configured && (
        <section className="r7-section">
          <SectionHeader title="Результаты" action="За всё время" />
          <Card>
            <div className="r7-stats">
              {[
                ["Приглашённые", pFriend.summary.invited],
                ["Состоявшиеся покупки", pFriend.summary.purchases],
                ["Выдано наград", pFriend.summary.rewards],
                ...("usedMinor" in pFriend.summary
                  ? [["Использовано", formatMinor(pFriend.summary.usedMinor ?? 0, currency)]]
                  : []),
              ].map(([label, count]) => (
                <StatTile key={label} label={String(label)} count={count} onClick={() => setMore(true)} />
              ))}
            </div>
            <button type="button" className="r7-text-link" onClick={() => setMore(true)}>
              Подробнее
              <ChevronRight size={16} />
            </button>
          </Card>
        </section>
      )}
      {id === "regular" && view.configured && (
        <section className="r7-section">
          <SectionHeader title="Результаты" />
          <Card>
            {orders.isError ? (
              <p>
                Не удалось загрузить результаты{" "}
                <Button variant="secondary" onClick={() => void orders.refetch()}>
                  Повторить
                </Button>
              </p>
            ) : !orders.data ? (
              <p>Загружаем результаты…</p>
            ) : (
              <div className="r7-stats">
                <StatTile label="Регулярных покупателей" count={pRegular.count} onClick={() => setMore(true)} />
                <StatTile label="Заказы в работе" count={orders.data.active} onClick={() => setMore(true)} />
              </div>
            )}
            <button type="button" className="r7-text-link" onClick={() => setMore(true)}>
              Подробнее
              <ChevronRight size={16} />
            </button>
          </Card>
        </section>
      )}
    </>
  );
}
