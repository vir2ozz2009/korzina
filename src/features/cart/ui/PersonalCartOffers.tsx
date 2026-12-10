import type { Cart } from "../../../shared/contracts/cart";
import { formatOfferPeriod } from "../../../shared/datetime";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { shopTimeZone } from "../../../shared/shop-api";
import { usePersonalCartOffers, useSelectPersonalOffer } from "../api";
import { promoMessage } from "./promo-message";

export function PersonalCartOffers({ cart, currency }: { cart: Cart; currency: string }) {
  const query = usePersonalCartOffers(cart.revision);
  const mutation = useSelectPersonalOffer();
  if (!query.data?.length) return query.isError ? <p role="status">Личные скидки пока недоступны</p> : null;
  const select = (id: string | null) => mutation.mutate({ id, revision: cart.revision });
  return (
    <fieldset className="space-y-3" disabled={mutation.isPending}>
      <legend className="text-title-3">Личная скидка</legend>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="radio"
          name="personal-offer"
          checked={!cart.promo?.selectedPersonalId}
          onChange={() => select(null)}
        />
        Выгоднее автоматически
      </label>
      {query.data.map((offer) => (
        <label key={offer.id} className="flex min-h-11 items-start gap-3">
          <input
            type="radio"
            name="personal-offer"
            className="mt-1"
            checked={cart.promo?.selectedPersonalId === offer.id}
            disabled={!!offer.reason}
            onChange={() => select(offer.id)}
          />
          <span>
            {offer.source === "referral" && <span className="block text-small text-primary-text">За приглашение</span>}
            <span className="block">
              {offer.discount.type === "percent"
                ? `${fromBasisPoints(offer.discount.value)}%`
                : formatMinor(offer.discount.value, currency)}{" "}
              · {offer.expiresAt ? formatOfferPeriod(undefined, offer.expiresAt, shopTimeZone) : "Без срока"}
            </span>
            <span className="block text-small text-muted-foreground">
              {offer.reason
                ? (promoMessage({ reason: offer.reason }, currency) ?? "Условия не выполнены")
                : `Экономия ${formatMinor(offer.savingsMinor, currency)}`}
            </span>
            {cart.adjustments.some((adjustment) => adjustment.sourceId === offer.id) ? (
              <span className="block text-small">Применена</span>
            ) : cart.promo?.selectedPersonalId === offer.id && !offer.reason ? (
              <span className="block text-small">Не применена: другая акция выгоднее</span>
            ) : null}
          </span>
        </label>
      ))}
      {mutation.isError && <p role="alert">Не удалось выбрать скидку. {mutation.error.message}</p>}
      {cart.promo?.personalSelectionUnavailable && (
        <p role="status">Выбранная скидка недоступна. Выбрана наиболее выгодная.</p>
      )}
    </fieldset>
  );
}
