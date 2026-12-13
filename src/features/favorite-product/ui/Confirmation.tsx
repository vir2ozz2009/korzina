import type { FavoriteConfirmation } from "../../../shared/contracts/favorite-product";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Price } from "../../../ui/Price";
import { dateAt, Photo, Progress } from "./Conditions";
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
  const { product, currency, assignment: a } = c;
  const v = product.variants.find((item) => item.id === c.input.variantId)!;
  const tomorrow = a.terms.startMode === "next-day";
  const renew = c.input.action === "renew";
  return (
    <div className="page r5-profile-inner">
      <Card className="r5-card">
        <div className="product-line">
          <Photo size={64} name={product.name} image={product.image} />
          <div>
            <h2>{product.name}</h2>
            <p className="muted">Пример для фасовки {v.name}</p>
          </div>
        </div>
        <fieldset disabled={busy} className="r5-radio-group">
          <legend>Фасовка для примера цены</legend>
          {product.variants.map((pack) => (
            <label key={pack.id}>
              <input
                type="radio"
                name="favorite-example-pack"
                checked={pack.id === v.id}
                onChange={() => select(pack.id)}
              />
              <span>{pack.name}</span>
            </label>
          ))}
        </fieldset>
        <div className="prices">
          <Price amountMinor={v.expectedMinor} oldMinor={v.baseMinor} currency={currency} size="label" />
        </div>
        <p className="muted">
          {tomorrow ? "Будет рассчитана по цене на момент покупки." : "Ожидаемая цена выбранной фасовки."}
        </p>
        <p>
          Вы выбираете товар целиком. Скидка действует на все его видимые фасовки; количество покупок не ограничено.
        </p>
      </Card>
      <Card className="r5-card">
        <h2>{tomorrow ? "Скидка начнётся завтра" : "Скидка начнётся сразу"}</h2>
        <p>Новый выбор начнёт действовать {dateAt(a.startAt, a.timeZone)} по времени магазина.</p>
        {c.current && c.current.productId !== product.productId && (
          <p className="muted">
            {tomorrow
              ? `Текущий любимый товар продолжит действовать до собственного окончания или до ${dateAt(a.startAt, a.timeZone)}. Затем его заменит ${product.name}.`
              : "Новый товар заменит текущий сразу после подтверждения."}
          </p>
        )}
        <p className="muted">Можно изменить {dateAt(c.changeAllowedAt ?? a.nextChangeAt, a.timeZone)}</p>
        {c.participation && (c.participation.missingMinor !== 0 || c.canConfirm) && (
          <Progress value={c.participation} currency={currency} />
        )}
        {!c.canConfirm && (!c.participation || c.participation.missingMinor === 0) && (
          <p className="muted">
            {c.reason === "change-too-early" && c.changeAllowedAt
              ? `Можно изменить ${dateAt(c.changeAllowedAt, a.timeZone)}`
              : c.reason === "not-renewable"
                ? "Продление пока недоступно"
                : "Выбор временно недоступен"}
          </p>
        )}
        <Button full disabled={!c.canConfirm || busy} onClick={submit}>
          {renew ? "Продлить" : tomorrow ? "Подтвердить выбор на завтра" : "Подтвердить выбор"}
        </Button>
        <Button full disabled={busy} variant="secondary" onClick={back}>
          Назад
        </Button>
        <p className="muted">Товар не будет добавлен в корзину</p>
      </Card>
    </div>
  );
}
