import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { formatOfferPeriod } from "../../../shared/datetime";
import { fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Price } from "../../../ui/Price";
import { RatingStar } from "../../../ui/RatingStar";
import { ContactSheet, startContactLogin, useContact } from "../../contact";
import { useFavoritePrices, useFavoriteStatus, usePublicTerms } from "../api";
import { FavoriteTermsSheet, useStartChoice } from "./BuyerEntry";
import { dateAt, Photo, Progress, shortDuration, shortStart } from "./Conditions";
import { Feedback } from "./Feedback";
export function FavoriteProfile() {
  const terms = usePublicTerms(),
    contact = useContact(!!terms.data?.program),
    linked = !!contact.data?.telegramLinked;
  const query = useFavoriteStatus(!!terms.data?.program && linked);
  const prices = useFavoritePrices(linked);
  const [login, setLogin] = useState(false);
  const [sheet, setSheet] = useState<"view" | "choose">();
  const start = useStartChoice(),
    nav = useNavigate();
  const s = linked ? query.data : undefined,
    t = linked ? s?.program : terms.data?.program;
  const current = s?.current,
    future = s?.future,
    expired = !!current && !current.unavailable && current.productId !== s.activeProductId;
  const retry = terms.error ? terms : contact.error ? contact : query;
  const blocked = s?.hasSelection ? !s.canChange && !s.canRenew : s && !s.canChoose;
  const choose = () => start(s?.canRenew ? (current?.variantId ?? undefined) : undefined, !!s?.canRenew);
  return (
    <Screen
      className="r5-region"
      contentClassName="r5-profile-inner"
      template="form"
      header={<Header title="Любимый товар" />}
    >
      {retry.error ? (
        <Feedback error={retry.error} retry={() => void retry.refetch()} />
      ) : terms.isPending || (terms.data?.program && (contact.isPending || (linked && query.isPending))) ? (
        <Card aria-busy="true">Загружаем условия…</Card>
      ) : !t ? (
        <Card>Программа отключена</Card>
      ) : (
        <div tabIndex={-1} data-favorite-return-row className="r1-favorite favorite-profile-section grid gap-3">
          <Card className="r5-card" aria-label="Любимый товар">
            <h2>
              {current && !current.unavailable
                ? `−${fromBasisPoints(t.rateBps)}% на ${current.name?.toLocaleLowerCase("ru-RU")} с ${dateAt(current.startAt, current.timeZone).split(",")[0]}`
                : "Любимый товар"}
            </h2>
            <p>
              {shortStart(t)} · {shortDuration(t)} · менять раз в {t.changeDays} дн.
            </p>
            {future && (
              <div className="favorite-rule">
                <span className="favorite-label">
                  <RatingStar size={14} />
                  Любимый товар с завтрашнего дня
                </span>
                <strong>{future.unavailable ? "Выбранный товар недоступен" : future.name}</strong>
                <p className="favorite-muted">
                  {future.unavailable
                    ? "Товар больше не участвует. Выберите другой без ожидания"
                    : formatOfferPeriod(future.startAt, future.endAt, future.timeZone)}
                </p>
              </div>
            )}
            {s?.participation && (
              <Progress value={s.participation} currency={s.currency} store={() => void nav({ to: "/catalog" })} />
            )}
            {!s?.hasSelection && (
              <p className="favorite-muted">
                {linked
                  ? `${shortStart(t)} · ${shortDuration(t)} · менять раз в ${t.changeDays} дн.`
                  : "Войдите через Telegram, чтобы выбрать любимый товар"}
              </p>
            )}
            {s?.reason === "change-too-early" && s.changeAllowedAt && (
              <p className="favorite-muted">Можно изменить {dateAt(s.changeAllowedAt, s.timeZone)}</p>
            )}
            {(!s?.participation || s.participation.missingMinor === 0) && (
              <Button
                full
                variant={blocked ? "secondary" : "soft"}
                data-favorite-trigger="profile-choose"
                disabled={!!blocked}
                onClick={() => {
                  if (!linked) {
                    startContactLogin("link");
                    setLogin(true);
                  } else choose();
                }}
              >
                {!linked
                  ? "Войти через Telegram"
                  : s?.canRenew
                    ? "Продлить"
                    : s?.hasSelection
                      ? "Изменить"
                      : "Выбрать товар"}
              </Button>
            )}
            {s?.canRenew && s.canChange && (
              <Button data-favorite-trigger="profile-change" full variant="secondary" onClick={() => start()}>
                Изменить
              </Button>
            )}
            {expired && future && (
              <p className="favorite-muted">Продление недоступно: уже подтверждён будущий выбор.</p>
            )}
          </Card>
          {current && (
            <Card className="r5-card">
              <div className="product-line">
                <Photo name={current.name ?? "Товар"} image={current.image} />
                <div>
                  <strong>{current.unavailable ? "Выбранный товар недоступен" : current.name}</strong>
                  {prices.data?.product?.variants[0] && (
                    <Price
                      amountMinor={prices.data.product.variants[0].expectedMinor}
                      oldMinor={prices.data.product.variants[0].baseMinor}
                      currency={prices.data.currency}
                    />
                  )}
                  {current.soldOut && <p className="muted">нет в наличии</p>}
                  {expired && <p className="muted">Срок скидки закончился</p>}
                </div>
              </div>
            </Card>
          )}
          {sheet && terms.data && (
            <FavoriteTermsSheet
              terms={{ ...terms.data, program: t }}
              close={() => setSheet(undefined)}
              begin={sheet === "choose" ? choose : undefined}
              label={sheet === "choose" ? "Выбрать товар" : undefined}
            />
          )}
        </div>
      )}
      <ContactSheet mode={login ? "link" : undefined} close={() => setLogin(false)} />
    </Screen>
  );
}
