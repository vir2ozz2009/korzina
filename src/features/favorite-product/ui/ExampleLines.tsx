import type { Cart } from "../../../shared/contracts/cart";
import { formatMinor, multiplyMinor } from "../../../shared/money";
import { Card } from "../../../ui/Card";
import { Price } from "../../../ui/Price";
import { Stepper } from "../../../ui/Stepper";
import { Photo } from "./Conditions";
export function ExampleLines({
  cart,
  currency,
  change,
}: {
  cart: Cart;
  currency: string;
  change: (variant: string, quantity: number) => void;
}) {
  const money = (n: number) => formatMinor(n, currency);
  return (
    <Card>
      <h2 className="text-title-2">Ваш заказ</h2>
      {!cart.lines.length && <p>Пока нет товаров в примере</p>}
      {cart.lines.map((l) => {
        const a = cart.adjustments.find((a) => a.allocations?.some((p) => p.variantId === l.variantId && p.amount > 0));
        const paid = a?.allocations?.find((v) => v.variantId === l.variantId)?.units;
        return (
          <div key={l.variantId} className="favorite-product-row">
            <Photo image={l.image ?? null} name={l.name} size={64} />
            <div>
              <h3>{l.name}</h3>
              <p className="favorite-muted">
                {l.unit} ·{" "}
                {money(paid?.length === 1 && paid[0].quantity === l.quantity ? paid[0].paidMinor : l.priceMinor)} / шт.
              </p>
              <Price
                amountMinor={l.totalMinor ?? 0}
                oldMinor={multiplyMinor(l.oldPriceMinor ?? l.priceMinor, l.quantity)}
                currency={currency}
                size="title-3"
              />
              <p className="favorite-muted">{a?.label ?? (l.oldPriceMinor ? "Цена по акции" : "Обычная цена")}</p>
              <Stepper value={l.quantity} max={l.stock ?? 999} onChange={(n) => change(l.variantId, n)} />
            </div>
          </div>
        );
      })}
      <p className="favorite-muted">На одну единицу применяется одна товарная скидка.</p>
    </Card>
  );
}
