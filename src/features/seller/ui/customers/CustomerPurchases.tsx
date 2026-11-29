import type { CustomerSummary } from "../../../../shared/contracts/customer";
import { formatShopDate } from "../../../../shared/datetime";
import { formatMinor } from "../../../../shared/money";
import { Card } from "../../../../ui/Card";

export function CustomerPurchases({
  summary,
  zone,
  onActive,
}: {
  summary: CustomerSummary;
  zone: string;
  onActive: () => void;
}) {
  return (
    <Card>
      <h3 className="text-title-3">Покупки</h3>
      {summary.money && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-small text-muted-foreground">Сумма покупок</p>
            <p className="text-title-2">{formatMinor(summary.money.purchasesMinor, summary.money.currency)}</p>
          </div>
          <div>
            <p className="text-small text-muted-foreground">Средний чек</p>
            <p className="text-title-2">
              {summary.money.averageMinor === null
                ? "—"
                : formatMinor(summary.money.averageMinor, summary.money.currency)}
            </p>
          </div>
        </div>
      )}
      <div className="grid grid-cols-3 gap-2 py-3">
        <div>
          <p className="text-small">Всего заказов</p>
          <strong>{summary.totalOrders}</strong>
        </div>
        <div>
          <p className="text-small">Выполнено</p>
          <strong>{summary.completed}</strong>
        </div>
        <button type="button" className="min-h-11 text-left text-primary-text" onClick={onActive}>
          <span className="block text-small">В работе</span>
          <strong>{summary.inProgress}</strong>
        </button>
      </div>
      <p className="text-small text-muted-foreground">
        Последняя покупка:{" "}
        {summary.lastCompletedAt ? formatShopDate(Date.parse(summary.lastCompletedAt), zone) : "Ещё не покупал"}
      </p>
      {!summary.historyComplete && <p>История покупок неполная</p>}
    </Card>
  );
}
