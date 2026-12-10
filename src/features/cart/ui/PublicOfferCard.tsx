import { Package, Percent, Ticket } from "lucide-react";
import type { PublicPromo } from "../../../shared/contracts/promo";
import { formatOfferPeriod } from "../../../shared/datetime";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";

export function PublicOfferCard({
  offer,
  currency,
  pending,
  applied = false,
  conditions,
  apply,
}: {
  offer: PublicPromo;
  currency: string;
  pending: boolean;
  applied?: boolean;
  conditions: () => void;
  apply: () => void;
}) {
  const money = (amount: number) => formatMinor(amount, currency);
  const gift = offer.group?.type === "gift";
  const benefit = gift
    ? `${offer.group?.type === "gift" ? offer.group.gift : 1} в подарок`
    : offer.group?.type === "bundle"
      ? `Набор за ${money(offer.group.priceMinor)}`
      : offer.discount.type === "percent"
        ? `Скидка ${fromBasisPoints(offer.discount.value)}%`
        : `−${money(offer.discount.value)}`;
  return (
    <Card className="c34-offer-card">
      <div className="c34-offer-heading">
        <span className="c34-offer-icon">
          {gift ? <Package size={22} /> : offer.code ? <Ticket size={22} /> : <Percent size={22} />}
        </span>
        <span className="c34-offer-kind">{gift ? "Подарок" : offer.code ? "Промокод" : "Акция"}</span>
      </div>
      <p className="c34-offer-benefit">{benefit}</p>
      <h3 className="text-label">{offer.name}</h3>
      <p className="text-meta">
        {[
          offer.minimumMinor && `От ${money(offer.minimumMinor)}`,
          offer.minimumQuantity && `От ${offer.minimumQuantity} шт.`,
          offer.scopeNames.join(", "),
          offer.confirmed && "Через Telegram",
          offer.purchase && `${offer.purchase.mode === "exact" ? "Заказ" : "С заказа"} №${offer.purchase.number}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p className="text-small text-muted-foreground">
        {offer.personalLimit ? `До ${offer.personalLimit} на покупателя · ` : ""}
        {formatOfferPeriod(offer.fromDate, offer.throughDate, "UTC")}
        {!offer.code ? (applied ? " · Применена" : " · применяется автоматически") : ""}
      </p>
      <div className="c34-two">
        <Button variant="secondary" onClick={conditions}>
          Условия
        </Button>
        {offer.code && (
          <Button disabled={pending || !offer.applicable || applied} onClick={apply}>
            {applied ? "Применён" : "Применить"}
          </Button>
        )}
      </div>
    </Card>
  );
}
