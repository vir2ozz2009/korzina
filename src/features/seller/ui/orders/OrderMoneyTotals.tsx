import type { SellerOrder } from "../../../../shared/contracts/seller-order";
import { deliveryBenefitLabel } from "../../../../shared/delivery-benefit";
import { formatMinor } from "../../../../shared/money";

export function OrderMoneyTotals({ order }: { order: SellerOrder }) {
  const amount = (value: number) => formatMinor(value, order.currency);
  return (
    <>
      <dl className="space-y-1">
        <div className="flex justify-between gap-2">
          <dt>Товары</dt>
          <dd>{amount(order.itemsMinor)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt>Доставка</dt>
          <dd>{amount(order.deliveryMinor)}</dd>
        </div>
        <div className="flex justify-between gap-2 text-label">
          <dt>Итого магазину</dt>
          <dd>{amount(order.totalMinor)}</dd>
        </div>
      </dl>
      {order.stage !== "cancelled" && order.deliveryBenefit && (
        <p>
          {deliveryBenefitLabel(order.deliveryBenefit)}
          {order.deliveryBenefit.state === "applied" && (
            <>
              {" "}
              · Исходная доставка {amount(order.deliveryBenefit.baseMinor ?? 0)} · скидка{" "}
              {amount(order.deliveryBenefit.amountMinor)} · К доплате за доставку 0 ₽
            </>
          )}
        </p>
      )}
    </>
  );
}
