import { Ticket } from "lucide-react";
import type { Cart } from "../../../shared/contracts/cart";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { usePersonalCartOffers } from "../../cart";
export function CartReferral({
  cart,
  currency,
  enabled,
  choose,
}: {
  cart: Cart;
  currency: string;
  enabled: boolean;
  choose: () => void;
}) {
  const query = usePersonalCartOffers(enabled ? cart.revision : undefined);
  const offers = query.data?.filter((o) => o.source === "referral") ?? [];
  const offer =
    offers.find((o) => cart.adjustments.some((a) => a.sourceId === o.id)) ??
    offers.find((o) => o.id === cart.promo?.selectedPersonalId) ??
    offers[0];
  if (!enabled || !offer || query.isError) return null;
  const applied = cart.adjustments.some((a) => a.sourceId === offer.id);
  const winning = cart.adjustments.find((a) => a.kind === "promotion" && a.amount < 0);
  const alternative = !applied && offer.savingsMinor > 0 && !!winning;
  const value = offer.discount.type === "fixed" ? formatMinor(offer.discount.value, currency) : "";
  const saving = Math.abs(winning?.amount ?? 0);
  return (
    <div className="ref-typography -mx-5 bg-background">
      <Card className="ref-cart-offer">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <h2 className="text-title-3">Личное предложение</h2>
          <Ticket size={22} />
        </div>
        <p className="text-label">
          {alternative ? `Акция магазина · −${formatMinor(saving, currency)}` : `За приглашение · ${value}`}
        </p>
        {offer.reason === "regular_price" ? (
          <>
            <p className="text-caption leading-4.5 font-normal text-muted-foreground">
              Скидка действует на товары без скидки
            </p>
            <p className="text-caption leading-4.5 font-normal text-muted-foreground">
              Скидка за приглашение остаётся на следующий заказ.
            </p>
          </>
        ) : alternative ? (
          <p className="text-caption leading-4.5 font-normal text-muted-foreground">
            Применена более выгодная акция. Скидка за приглашение осталась доступной.
          </p>
        ) : (
          <p className="text-caption leading-4.5 font-normal text-muted-foreground">
            Один раз · Применяется автоматически
          </p>
        )}
        <Button full variant="secondary" onClick={choose}>
          Выбрать предложение
        </Button>
      </Card>
    </div>
  );
}
