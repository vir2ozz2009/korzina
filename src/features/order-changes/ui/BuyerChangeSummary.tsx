import type { CompositionSummary } from "../../../shared/contracts/order-changes";
import { shopDateTime } from "../../../shared/datetime";
import { formatMinor } from "../../../shared/money";
import { Card } from "../../../ui/Card";

export function BuyerChangeSummary({
  change,
  timeZone,
  money = true,
}: {
  change: CompositionSummary;
  timeZone: string;
  money?: boolean;
}) {
  const time = shopDateTime(change.createdAt, timeZone);
  const totals = change.totals;
  const rub = (amount: number) => formatMinor(amount, totals.currency);
  return (
    <Card>
      <section
        className="c153-seller-summary space-y-3 border-l-3 border-primary pl-3"
        aria-label="Последнее изменение заказа"
      >
        <div>
          <h2 className="text-title-3">Изменён покупателем</h2>
          <p className="text-meta text-muted-foreground">
            {time.date}, {time.time}
          </p>
        </div>
        <ul className="space-y-2 text-meta">
          {change.lines.map(({ id, before, after }) => {
            const delta = (after?.quantity ?? 0) - (before?.quantity ?? 0);
            const line = after ?? before;
            return (
              <li key={id}>
                {delta > 0 ? "+" : "−"} {Math.abs(delta)} × {line?.name} · {line?.unit}
              </li>
            );
          })}
        </ul>
        {money && (
          <div className="c153-totals space-y-2" aria-live="polite">
            <div className="flex items-baseline justify-between gap-4 text-title-3">
              <span>Сумма заказа</span>
              <span>{rub(totals.currentMinor)}</span>
            </div>
            {!!totals.paidMinor && (
              <div className="flex items-baseline justify-between gap-4 text-meta">
                <span>Оплачено</span>
                <span>{rub(totals.paidMinor)}</span>
              </div>
            )}
            {!!totals.topUpMinor && (
              <div className="flex items-baseline justify-between gap-4 text-label text-primary-strong">
                <span>К доплате</span>
                <span>{rub(totals.topUpMinor)}</span>
              </div>
            )}
            {!!totals.refundMinor && (
              <div className="flex items-baseline justify-between gap-4 text-label text-primary-strong">
                <span>К возврату</span>
                <span>{rub(totals.refundMinor)}</span>
              </div>
            )}
          </div>
        )}
      </section>
    </Card>
  );
}
