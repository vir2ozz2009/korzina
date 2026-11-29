import type { Cart } from "../../../../shared/contracts/cart";
import { addMinor, formatMinor, multiplyMinor } from "../../../../shared/money";

export function PersonalExampleNotice({ groupRecipient }: { groupRecipient?: { id: string; displayName: string } }) {
  return (
    <>
      <p className="text-small text-muted-foreground">Пример, не заказ · Без расчёта доставки</p>
      {groupRecipient && (
        <p className="text-small">
          Пример для {groupRecipient.displayName} · {groupRecipient.id}. У других покупателей итог может отличаться.
        </p>
      )}
      <p className="text-small text-muted-foreground">
        Текущие цены и доступность могут отличаться от прошлого заказа.
      </p>
    </>
  );
}

export function PersonalExampleSummary({
  before,
  after,
  winner,
  currency,
}: {
  before: Cart;
  after: Cart;
  winner?: { label: string } | null;
  currency: string;
}) {
  const items =
    after.itemsMinor ?? addMinor(...after.lines.map((line) => multiplyMinor(line.priceMinor, line.quantity)));
  return (
    <div className="space-y-3 px-4">
      <div className="flex justify-between gap-3">
        <span>Товары</span>
        <span>{formatMinor(items, currency)}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span>До нового предложения</span>
        <span>{formatMinor(before.totalMinor, currency)}</span>
      </div>
      {after.adjustments.length ? (
        after.adjustments.map((adjustment, index) => (
          <div
            className="flex justify-between gap-3"
            key={`${adjustment.sourceId}-${adjustment.label}-${JSON.stringify(adjustment.allocations)}`}
          >
            <span>{index === 0 ? (winner?.label ?? adjustment.label) : adjustment.label}</span>
            <span>−{formatMinor(-adjustment.amount, currency)}</span>
          </div>
        ))
      ) : (
        <p>Без скидки</p>
      )}
      <div className="flex justify-between gap-3">
        <span>Итого с предложением</span>
        <span>{formatMinor(after.totalMinor, currency)}</span>
      </div>
    </div>
  );
}
