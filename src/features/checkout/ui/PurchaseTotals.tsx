import type { OrderStage } from "../../../shared/contracts/buyer-order";
import type { CartAdjustment } from "../../../shared/contracts/cart";
import type { CashbackSnapshot } from "../../../shared/contracts/cashback";
import type { PurchaseQuote } from "../../../shared/contracts/checkout";
import type { DeliveryBenefit } from "../../../shared/contracts/promo";
import type { ReceivingAvailability } from "../../../shared/contracts/receiving";
import { hasFreeDeliveryBenefit } from "../../../shared/delivery-benefit";
import { favoriteLine } from "../../../shared/favorite-line";
import { formatMinor, multiplyMinor } from "../../../shared/money";
import { beforeRegularDiscount } from "../../../shared/regular-orders";
import { Card } from "../../../ui/Card";
import { Divider } from "../../../ui/Divider";
import { ProductRow } from "../../../ui/ProductRow";
import { BuyerCashbackSummary } from "../../cashback";
import { usePublicTerms } from "../../favorite-product";

export function PurchaseTotals({
  lines,
  itemsMinor,
  itemsBeforeDiscountMinor,
  adjustments,
  totalMinor,
  deliveryMinor,
  deliveryBenefit,
  stage,
  currency,
  fulfillment,
  done = false,
  compact = false,
  cashback,
}: {
  lines?: PurchaseQuote["lines"];
  itemsMinor: number;
  itemsBeforeDiscountMinor?: number;
  adjustments?: CartAdjustment[];
  totalMinor: number;
  deliveryMinor: number;
  deliveryBenefit?: DeliveryBenefit;
  stage?: OrderStage;
  currency: string;
  fulfillment: Extract<ReceivingAvailability, { available: true }>;
  done?: boolean;
  compact?: boolean;
  cashback?: CashbackSnapshot;
}) {
  const terms = usePublicTerms(!done);
  const amount = (minor: number) => formatMinor(minor, currency);
  const delivery = fulfillment.mode === "delivery" ? fulfillment : undefined;
  const courier = delivery?.payee === "courier";
  const benefit = stage !== "cancelled" && hasFreeDeliveryBenefit(deliveryBenefit);
  const fee = courier ? delivery.feeMinor : deliveryMinor;
  const lateCost = !benefit && !!delivery && (delivery.feeMinor === null || delivery.unverified);
  const free = benefit || delivery?.tariff === "free" || (!lateCost && fee === 0);
  return (
    <Card className="r1-totals">
      {!compact && !done && (terms.data?.program || adjustments?.some((a) => a.kind === "favorite_product")) && (
        <div className="favorite-checkout-lines grid gap-3">
          <h2 className="text-title-3">Ваш заказ</h2>
          {lines?.map((line) => (
            <ProductRow
              key={line.variantId}
              {...line}
              image={line.image ?? undefined}
              amountMinor={beforeRegularDiscount(line.totalMinor, line.variantId, adjustments)}
              oldMinor={
                line.oldPriceMinor
                  ? multiplyMinor(line.quantity, line.oldPriceMinor)
                  : line.promoSavingsMinor
                    ? multiplyMinor(line.quantity, line.priceMinor)
                    : undefined
              }
              currency={currency}
              priceReason={
                adjustments?.find(
                  (a) =>
                    a.kind === "promotion" && a.allocations?.some((p) => p.variantId === line.variantId && p.amount),
                )?.label ?? (line.oldPriceMinor ? "Цена по акции" : "Обычная цена")
              }
              {...favoriteLine(line, adjustments, currency)}
            />
          ))}
        </div>
      )}
      <div className="flex justify-between gap-2">
        <span>Товары</span>
        <strong>{amount(itemsBeforeDiscountMinor ?? itemsMinor)}</strong>
      </div>
      {adjustments
        ?.filter(
          (item) =>
            item.kind === "promotion" ||
            item.kind === "favorite_product" ||
            (item.kind === "cashback" && item.amount !== 0),
        )
        .map((item) => (
          <div key={item.sourceId} className="flex justify-between gap-2">
            <span>{item.label}</span>
            <strong>−{amount(-item.amount)}</strong>
          </div>
        ))}
      {!!cashback?.spendMinor && !adjustments?.some((item) => item.sourceId === "cashback") && (
        <div className="flex justify-between gap-2">
          <span>Кэшбэк</span>
          <strong>−{amount(cashback.spendMinor)}</strong>
        </div>
      )}
      {delivery && (
        <div className="r1-money flex min-w-0 items-baseline justify-between gap-3 [&>span]:min-w-0 [&>span]:wrap-anywhere [&>strong]:max-w-2/3 [&>strong]:text-right [&>strong]:wrap-anywhere">
          <span>{courier && !free && !lateCost ? "Доставка курьеру" : "Доставка"}</span>
          <span className="text-right">
            {free ? "Бесплатно" : lateCost ? "Согласуем после заказа" : amount(fee ?? 0)}
          </span>
        </div>
      )}
      <Divider />
      <div className="r1-money flex min-w-0 items-baseline justify-between gap-3 [&>span]:min-w-0 [&>span]:wrap-anywhere [&>strong]:max-w-2/3 [&>strong]:text-right [&>strong]:wrap-anywhere">
        <span className="text-label">{done ? "Сумма заказа" : "К оплате"}</span>
        <strong className="text-title-3">{amount(totalMinor)}</strong>
      </div>
      {done && lateCost && !courier && (
        <p className="text-meta text-muted-foreground">Магазин свяжется с вами и уточнит стоимость.</p>
      )}
      {cashback && <BuyerCashbackSummary {...{ cashback, currency, stage }} />}
    </Card>
  );
}
