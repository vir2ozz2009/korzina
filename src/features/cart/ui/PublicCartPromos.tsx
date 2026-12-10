import { Percent } from "lucide-react";
import type { Cart } from "../../../shared/contracts/cart";
import type { PublicPromo } from "../../../shared/contracts/promo";
import { formatOfferPeriod } from "../../../shared/datetime";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Divider } from "../../../ui/Divider";
import { ListItem } from "../../../ui/ListItem";
import { PublicOfferCard } from "./PublicOfferCard";

export type PublicOffers = {
  offers: PublicPromo[];
  zone?: string;
  failed: boolean;
  refresh: () => void;
};

export function PublicCartPromos({
  offers,
  selected,
  currency,
  zone,
  open,
  apply,
  pending,
  manual: _manual,
  retry,
  hasPersonal = false,
  cart,
}: {
  offers: PublicPromo[];
  zone?: string;
  selected?: string;
  currency: string;
  open: (id: string) => void;
  apply: (offer: PublicPromo) => void;
  pending: boolean;
  manual: () => void;
  retry?: () => void;
  hasPersonal?: boolean;
  cart?: Cart;
}) {
  const money = (value: number) => formatMinor(value, currency);
  const benefit = ({ discount, group }: PublicPromo) =>
    group?.type === "bundle"
      ? money(group.priceMinor)
      : discount.type === "fixed"
        ? money(discount.value)
        : `${fromBasisPoints(discount.value)}%`;
  const offer = offers.find(({ id }) => id === selected);
  if (selected && !offer && !retry) return <p role="status">Акция больше недоступна. Проверьте условия.</p>;
  if (!offer || retry) {
    return (
      <>
        {retry ? (
          <>
            <p role="status">Не удалось загрузить акции</p>
            <Button full variant="secondary" onClick={retry}>
              Повторить
            </Button>
          </>
        ) : offers.length ? (
          offers.map((item) => (
            <PublicOfferCard
              key={item.id}
              offer={item}
              currency={currency}
              pending={pending}
              applied={
                cart?.adjustments.some((adjustment) => adjustment.sourceId === item.id) ||
                (cart?.delivery?.benefit?.state !== "released" && cart?.delivery?.benefit?.offerId === item.id)
              }
              conditions={() => open(item.id)}
              apply={() => apply(item)}
            />
          ))
        ) : !hasPersonal ? (
          <p>Пока нет доступных акций</p>
        ) : null}
      </>
    );
  }
  const { discount, scopeNames, minimumMinor, minimumQuantity, fromDate, throughDate, purchase } = offer;
  return (
    <>
      <h3 className="text-title-3 wrap-anywhere">{offer.name}</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-caption [&_dd]:text-right [&_dd]:wrap-anywhere">
        <dt>Способ</dt>
        <dd>{offer.kind === "code" ? `Промокод ${offer.code}` : "Автоматически"}</dd>
        <dt>Товары</dt>
        <dd>{scopeNames.join(", ") || "Выбранные товары"}</dd>
        <dt>{offer.group?.type === "bundle" ? "Цена набора" : "Скидка"}</dt>
        <dd>{benefit(offer)}</dd>
        {discount.type === "percent" && discount.capMinor && (
          <>
            <dt>Максимум</dt>
            <dd>{money(discount.capMinor)}</dd>
          </>
        )}
        {minimumMinor && (
          <>
            <dt>От суммы</dt>
            <dd>{money(minimumMinor)}</dd>
          </>
        )}
        {minimumQuantity && (
          <>
            <dt>Количество</dt>
            <dd>От {minimumQuantity} шт.</dd>
          </>
        )}
        <dt>Срок</dt>
        <dd>
          {zone
            ? `${fromDate || "Сразу"} · ${throughDate ? `по ${throughDate} включительно` : "без срока"} · ${zone}`
            : formatOfferPeriod(fromDate, throughDate, "UTC")}
        </dd>
        {(offer.confirmed || purchase || offer.personalLimit) && (
          <>
            <dt>Покупатель</dt>
            <dd>Подтверждённый · Telegram</dd>
          </>
        )}
        {purchase && (
          <>
            <dt>Покупка</dt>
            <dd>
              {purchase.mode === "exact" ? "Только" : "Начиная с"} №{purchase.number}
            </dd>
          </>
        )}
        {offer.personalLimit && (
          <>
            <dt>Ограничение</dt>
            <dd>До {offer.personalLimit} на покупателя</dd>
          </>
        )}
      </dl>
      {offer.missingMinor && <p>Добавьте подходящих товаров ещё на {money(offer.missingMinor)}</p>}
      {offer.missingQuantity && <p>Добавьте подходящие товары · ещё {offer.missingQuantity} шт.</p>}
      {offer.reason === "regular_price" && <p>Скидка действует на товары без скидки</p>}
      {offer.code && (
        <Button full disabled={!offer.applicable} loading={pending} onClick={() => apply(offer)}>
          Применить
        </Button>
      )}
    </>
  );
}

export function PublicPromoTriggers({
  publicOffers,
  hint,
  currency,
  open,
  currentCode,
  hasPersonal: _hasPersonal,
}: {
  publicOffers?: PublicOffers;
  hint?: NonNullable<Cart["promo"]>["hint"];
  currency: string;
  open: (id?: string) => void;
  currentCode?: string;
  hasPersonal?: boolean;
}) {
  return (
    <>
      <ListItem
        variant="plain"
        title="Доступные акции"
        icon={<Percent size={22} className="text-primary-text" aria-hidden />}
        onClick={() => open()}
      />
      <Divider />
      {publicOffers?.offers
        .filter((item) => item.group?.type === "bundle" && item.applicable && item.code && item.code !== currentCode)
        .map((item) => (
          <ListItem
            key={item.id}
            variant="compact"
            title="Применить код"
            subtitle={item.name}
            onClick={() => open(item.id)}
          />
        ))}
      {publicOffers?.failed && (
        <p role="status" className="text-small text-muted-foreground">
          Акции пока недоступны. Промокод можно ввести вручную.{" "}
          <button type="button" className="min-h-11 underline" onClick={publicOffers.refresh}>
            Повторить
          </button>
        </p>
      )}
      {hint && (
        <div className="c34-goal">
          <Percent size={22} className="shrink-0 text-primary-text" aria-hidden />
          {publicOffers?.offers.some(({ id }) => id === hint.publicOfferId) ? (
            <button type="button" className="text-left" onClick={() => open(hint.publicOfferId)}>
              <span className="text-label">Скидка {hint.label}</span>
              <span className="block text-small text-muted-foreground">
                Добавьте товаров ещё на {formatMinor(hint.missingMinor, currency)}
              </span>
            </button>
          ) : (
            <p>
              <span className="text-label">Скидка {hint.label}</span>
              <span className="block text-small text-muted-foreground">
                Добавьте товаров ещё на {formatMinor(hint.missingMinor, currency)}
              </span>
            </p>
          )}
        </div>
      )}
    </>
  );
}
