import type { FavoriteConfirmation } from "../../../shared/contracts/favorite-product";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Price } from "../../../ui/Price";
import { Conditions, dateAt, Photo, Progress } from "./Conditions";
export function Confirmation({
  value: c,
  select,
  submit,
  back,
  busy,
}: {
  value: FavoriteConfirmation;
  select: (id: string) => void;
  submit: () => void;
  back: () => void;
  busy: boolean;
}) {
  const { product, currency, assignment: a } = c,
    v = product.variants.find((v) => v.id === c.input.variantId)!;
  const tomorrow = a.terms.startMode === "next-day",
    renew = c.input.action === "renew";
  return (
    <div className="favorite-confirmation grid gap-4">
      <div className="favorite-product-row">
        <Photo name={product.name} image={product.image} />
        <div>
          <h3>{product.name}</h3>
          <p className="favorite-muted">Пример для фасовки {v.name}</p>
        </div>
      </div>
      <fieldset disabled={busy} className="favorite-pack-options">
        <legend>Фасовка для примера цены</legend>
        {product.variants.map((pack) => (
          <label key={pack.id} className="favorite-pack-option">
            <input
              type="radio"
              name="favorite-example-pack"
              checked={pack.id === v.id}
              onChange={() => select(pack.id)}
            />
            <span>
              <strong>{pack.name}</strong>
              <span className="favorite-muted">Обычная цена {formatMinor(pack.baseMinor, currency, true)}</span>
              <span className="favorite-muted">
                С любимой скидкой {formatMinor(pack.favoriteMinor!, currency, true)}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="favorite-price-preview">
        <p className="text-label">
          {tomorrow ? "Пример по текущим ценам" : "По текущим ценам"} · {v.name}
        </p>
        <Price amountMinor={v.expectedMinor} oldMinor={v.baseMinor} currency={currency} />
        <p className="favorite-muted">
          {tomorrow ? "Будет рассчитана по цене на момент покупки." : "Ожидаемая цена выбранной фасовки."}
        </p>
      </div>
      <p className="favorite-muted">
        Вы выбираете товар целиком. Скидка действует на все его видимые фасовки; количество покупок не ограничено.
      </p>
      {v.reason === "sale" && (
        <div className="favorite-notice">Применена более выгодная акция · цена по акции. Товар останется любимым.</div>
      )}
      {tomorrow && (
        <div className="favorite-notice">
          <strong>Скидка начнётся завтра</strong>
          <p>
            Можно назначить товар сейчас: программа магазина начинает скидку со следующего дня. Новый выбор начнёт
            действовать {dateAt(a.startAt, a.timeZone)} по времени магазина.
          </p>
        </div>
      )}
      <Conditions
        buyer
        terms={c.program}
        timeZone={a.timeZone}
        currency={currency}
        assignment={a}
        changeAllowedAt={c.reason === "change-too-early" ? c.changeAllowedAt : undefined}
      />
      {c.participation && (c.participation.missingMinor !== 0 || c.canConfirm) && (
        <Progress value={c.participation} currency={currency} />
      )}
      {c.current && c.current.productId !== product.productId && (
        <div className="favorite-notice">
          {tomorrow
            ? "Текущий любимый товар продолжит действовать до собственного окончания или до " +
              dateAt(a.startAt, a.timeZone) +
              ". Затем его заменит " +
              product.name +
              "."
            : "Новый товар заменит текущий сразу после подтверждения."}
        </div>
      )}
      {!c.canConfirm && (!c.participation || c.participation.missingMinor === 0) && (
        <p className="favorite-muted">
          {c.reason === "change-too-early" && c.changeAllowedAt
            ? "Можно изменить " + dateAt(c.changeAllowedAt, a.timeZone)
            : c.reason === "not-renewable"
              ? "Продление пока недоступно"
              : "Выбор временно недоступен"}
        </p>
      )}
      {c.future && c.future.productId !== product.productId && (
        <p className="favorite-muted">
          {c.future.unavailable
            ? "Будущий выбор недоступен"
            : "Уже выбран товар с " + dateAt(c.future.startAt, c.future.timeZone)}
          {c.canConfirm ? ". Новый выбор заменит его после подтверждения." : "."}
        </p>
      )}
      <Button full size="lg" disabled={!c.canConfirm || busy} onClick={submit}>
        {renew ? "Продлить" : tomorrow ? "Подтвердить выбор на завтра" : "Подтвердить выбор"}
      </Button>
      <Button full disabled={busy} variant="secondary" onClick={back}>
        Назад
      </Button>
      <p className="favorite-muted">Товар не будет добавлен в корзину</p>
    </div>
  );
}
