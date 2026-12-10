import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import type { BuyerCompositionQuote } from "../../../shared/contracts/order-changes";
import { formatMinor } from "../../../shared/money";
import { Card } from "../../../ui/Card";

export function BuyerEditorTotals({ base, quote }: { base: BuyerOrder; quote?: BuyerCompositionQuote }) {
  const totals = quote?.totals;
  const paid = totals?.paidMinor ?? base.compositionAccess?.paidMinor ?? 0;
  const floor = quote?.floor ?? base.compositionAccess?.floor;
  const money = (amount: number) => formatMinor(amount, base.currency);
  return (
    <Card className="c153-editor-totals">
      <div className="flex items-baseline justify-between gap-4 text-meta">
        <span>{base.receiving.mode === "pickup" ? "Самовывоз" : "Доставка"}</span>
        <span>{base.deliveryMinor ? money(base.deliveryMinor) : "Бесплатно"}</span>
      </div>
      {!!floor?.amountMinor && (
        <p className="c153-lower-limit text-caption text-muted-foreground">
          Сумма товаров — не меньше {money(floor.amountMinor)},{" "}
          {floor.reason === "delivery"
            ? "иначе доставка станет платной"
            : floor.reason === "discount"
              ? "иначе не сохранится скидка"
              : "это минимальная сумма заказа"}
        </p>
      )}
      <div className="c153-totals space-y-2" aria-live="polite">
        <div className="flex items-baseline justify-between gap-4 text-title-3">
          <span>Сумма заказа</span>
          <span className="whitespace-nowrap text-right">{money(totals?.currentMinor ?? base.totalMinor)}</span>
        </div>
        {paid > 0 && (
          <div className="flex items-baseline justify-between gap-4 text-meta">
            <span>Оплачено</span>
            <span className="whitespace-nowrap text-right">{money(paid)}</span>
          </div>
        )}
        {!!totals?.topUpMinor && (
          <div className="flex items-baseline justify-between gap-4 text-label text-primary-strong">
            <span>К доплате</span>
            <span className="whitespace-nowrap text-right">{money(totals.topUpMinor)}</span>
          </div>
        )}
        {!!totals?.refundMinor && (
          <div className="flex items-baseline justify-between gap-4 text-label text-primary-strong">
            <span>К возврату</span>
            <span className="whitespace-nowrap text-right">{money(totals.refundMinor)}</span>
          </div>
        )}
        {!!quote?.restoredPointsMinor && (
          <div className="flex items-baseline justify-between gap-4 text-meta">
            <span>Вернутся баллы</span>
            <span>{money(quote.restoredPointsMinor)}</span>
          </div>
        )}
      </div>
    </Card>
  );
}
