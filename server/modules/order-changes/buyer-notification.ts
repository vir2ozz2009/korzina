import type { CompositionLine, CompositionTotals } from "../../../src/shared/contracts/order-changes";
import { formatMinor } from "../../../src/shared/money";

export function buyerCompositionNotification(
  storage: DurableObjectStorage,
  id: string,
  number: number,
  money: boolean,
) {
  const row = storage.sql
    .exec<{ details: string }>(
      "SELECT details FROM buyer_order_events WHERE id=? AND order_number=?",
      Number(id.slice("composition:".length)),
      number,
    )
    .one();
  const { lines, totals } = JSON.parse(row.details) as { lines: CompositionLine[]; totals: CompositionTotals };
  const changes = lines.slice(0, 6).map(({ before, after }) => {
    const line = after ?? before;
    const delta = (after?.quantity ?? 0) - (before?.quantity ?? 0);
    return `${delta > 0 ? "+" : "−"} ${Math.abs(delta)} × ${line?.name} · ${line?.unit}`;
  });
  return [
    `Заказ №${number} изменён покупателем`,
    ...changes,
    ...(money
      ? [
          `Новый итог · ${formatMinor(totals.currentMinor, totals.currency)}`,
          ...(totals.topUpMinor ? [`К доплате · ${formatMinor(totals.topUpMinor, totals.currency)}`] : []),
          ...(totals.refundMinor ? [`К возврату · ${formatMinor(totals.refundMinor, totals.currency)}`] : []),
        ]
      : []),
  ].join("\n");
}
