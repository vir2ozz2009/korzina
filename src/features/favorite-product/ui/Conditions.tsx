import type { ReactNode } from "react";
import type {
  FavoriteAssignment,
  FavoriteParticipation,
  FavoriteProductTerms,
} from "../../../shared/contracts/favorite-product";
import { formatOfferPeriod } from "../../../shared/datetime";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { ProductImage } from "../../../ui/ProductImage";
import type { ProductImageValue } from "../../../ui/product-image";
export const shortStart = (terms: FavoriteProductTerms) =>
  terms.startMode === "immediate" ? "Сразу" : "Со следующего дня";
export const shortDuration = (terms: FavoriteProductTerms) =>
  terms.durationDays ? `${terms.durationDays} дн.` : "без срока";
export function dateAt(value: number, zone: string) {
  return (
    new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: zone })
      .format(value)
      .replace(/\s*г\.$/u, "") +
    ", " +
    new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: zone }).format(value)
  );
}
export function zoneLabel(zone: string, at?: number) {
  const offset = new Intl.DateTimeFormat("en", { timeZone: zone, timeZoneName: "shortOffset" })
    .formatToParts(at ?? Date.now())
    .find((p) => p.type === "timeZoneName")
    ?.value.replace("GMT", "UTC");
  return `${zone === "Europe/Moscow" ? "Москва" : zone.replaceAll("_", " ")}, ${offset}`;
}
export function Photo({ image, name, size }: { image: ProductImageValue | null; name: string; size?: 64 | 80 }) {
  return (
    <ProductImage
      image={image}
      alt={name}
      sizes={size ? `${size}px` : undefined}
      className={`${size === 64 ? "size-16" : size === 80 ? "size-20" : "h-19 w-17"} shrink-0`}
    />
  );
}
export function Row({ name, value }: { name: string; value: ReactNode }) {
  return (
    <div className="favorite-money-row">
      <span>{name}</span>
      <span>{value}</span>
    </div>
  );
}
export function Conditions({
  terms: t,
  currency,
  timeZone,
  assignment: a,
  changeAllowedAt,
  buyer = false,
}: {
  terms: FavoriteProductTerms;
  currency: string;
  timeZone: string;
  assignment?: FavoriteAssignment;
  changeAllowedAt?: number | null;
  buyer?: boolean;
}) {
  return (
    <div className="conditions favorite-conditions">
      <Row name="Скидка" value={`${fromBasisPoints(t.rateBps)}%`} />
      <Row
        name="Товары"
        value={t.assortment.mode === "all" ? "Все подходящие" : `Выбрано: ${t.assortment.productIds.length}`}
      />
      {(!buyer || !a) && (
        <Row
          name="Начало"
          value={
            a
              ? dateAt(a.startAt, a.timeZone).replace(" г.,", ",") +
                (a.terms.startMode === "immediate" ? " · сразу" : "")
              : shortStart(t)
          }
        />
      )}
      <Row
        name="Условие участия"
        value={
          t.threshold
            ? `Покупки от ${formatMinor(t.threshold.amountMinor, currency)} за ${t.threshold.windowDays} дн.`
            : "Без предварительных покупок"
        }
      />
      {buyer && a ? (
        <Row name="Срок" value={formatOfferPeriod(a.startAt, a.endAt, a.timeZone)} />
      ) : (
        <Row
          name={a ? "Окончание" : "Срок скидки"}
          value={
            a
              ? a.endAt
                ? dateAt(a.endAt, a.timeZone)
                : "Без срока"
              : t.durationDays
                ? `${t.durationDays} дн.`
                : "Без срока"
          }
        />
      )}
      <Row
        name={a ? "Следующая смена" : "Можно менять"}
        value={a ? dateAt(changeAllowedAt ?? a.nextChangeAt, a.timeZone) : `Раз в ${t.changeDays} дн.`}
      />
      {!buyer && <p className="favorite-muted">Время магазина · {zoneLabel(timeZone, a?.startAt)}</p>}
    </div>
  );
}
export function Progress({
  value: p,
  currency,
  store,
}: {
  value: FavoriteParticipation;
  currency: string;
  store?: () => void;
}) {
  return (
    <div className="favorite-rule">
      {p.missingMinor === null ? (
        <p className="favorite-muted">Не удалось точно проверить старые покупки за выбранный период.</p>
      ) : (
        <>
          <strong>
            {p.missingMinor
              ? `Осталось купить ещё на ${formatMinor(p.missingMinor, currency)}`
              : "Можно выбрать любимый товар"}
          </strong>
          <p className="favorite-muted">
            Учитываем полученные и оплаченные товары за {p.fromDate} – {p.toDate}:{" "}
            {formatMinor(p.countedMinor, currency)} из {formatMinor(p.amountMinor, currency)}. Доставка и списанные
            баллы не учитываются.
          </p>
        </>
      )}
      {store && p.missingMinor !== 0 && (
        <Button full variant="secondary" onClick={store}>
          В магазин
        </Button>
      )}
    </div>
  );
}
