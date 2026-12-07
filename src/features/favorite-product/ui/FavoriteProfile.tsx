import { useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { FavoriteMark } from "../../../ui/FavoriteMark";
import { RatingStar } from "../../../ui/RatingStars";
import { useContact } from "../../contact";
import { useFavoriteStatus, usePublicTerms } from "../api";
import { FavoriteTermsSheet, useStartChoice } from "./BuyerEntry";
import { dateAt, Photo, Progress, shortDuration, shortStart, zoneLabel } from "./Conditions";
import { Feedback } from "./Feedback";
export function FavoriteProfile() {
  const terms = usePublicTerms(),
    contact = useContact(!!terms.data?.program),
    linked = !!contact.data?.telegramLinked;
  const query = useFavoriteStatus(!!terms.data?.program && linked);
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
    <Screen template="form" header={<Header title="Любимый товар" />}>
      {retry.error ? (
        <Feedback error={retry.error} retry={() => void retry.refetch()} />
      ) : terms.isPending || (terms.data?.program && (contact.isPending || (linked && query.isPending))) ? (
        <Card aria-busy="true">Загружаем условия…</Card>
      ) : !t ? (
        <Card>Программа отключена</Card>
      ) : (
        <div tabIndex={-1} data-favorite-return-row className="favorite-profile-section grid gap-3">
          <section className="favorite-block" aria-label="Любимый товар">
            <div className="favorite-block-title">
              <FavoriteMark />
              <div>
                <h2>Любимый товар</h2>
                <small className="favorite-muted">Скидка {fromBasisPoints(t.rateBps)}% на выбранный товар</small>
              </div>
            </div>
            {current && (
              <div className="favorite-badge">
                {!current.unavailable && <Photo name={current.name ?? ""} image={current.image} />}
                <div>
                  <h3 className="text-body font-semibold">
                    {current.unavailable ? "Выбранный товар недоступен" : current.name}
                  </h3>
                  <p className="text-small leading-[1.0625rem]">
                    {current.unavailable
                      ? "Товар больше не участвует. Выберите другой без ожидания"
                      : expired
                        ? "Срок скидки закончился"
                        : "Скидка " +
                          fromBasisPoints(t.rateBps) +
                          "% · " +
                          (current.effectiveEndAt
                            ? `До ${dateAt(current.effectiveEndAt, current.timeZone)}`
                            : "Без срока")}
                  </p>
                </div>
              </div>
            )}
            {current?.soldOut && !current.unavailable && (
              <p className="favorite-muted">Временно нет в наличии. Ваш выбор сохранён</p>
            )}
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
                    : "Начнёт действовать " +
                      dateAt(future.startAt, future.timeZone) +
                      ". " +
                      (future.endAt ? `Скидка до ${dateAt(future.endAt, future.timeZone)}. ` : "Без срока. ") +
                      (expired
                        ? "До начала новой скидки действует обычная цена."
                        : current
                          ? "Заменит текущий любимый товар."
                          : "")}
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
              <p className="favorite-muted">
                Можно изменить {dateAt(s.changeAllowedAt, s.timeZone)} · {zoneLabel(s.timeZone, s.changeAllowedAt)}
              </p>
            )}
            {(!s?.participation || s.participation.missingMinor === 0) && (
              <Button
                full
                variant={blocked ? "secondary" : "soft"}
                data-favorite-trigger="profile-choose"
                disabled={!!blocked}
                onClick={() => setSheet("choose")}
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
            <button
              type="button"
              data-favorite-trigger="profile-terms"
              className="favorite-text-link"
              onClick={() => setSheet("view")}
            >
              Условия программы <ChevronRight className="inline" size={16} />
            </button>
          </section>
          {t.startMode === "next-day" && (
            <Card>
              <h2 className="text-title-3">Почему скидка с завтра?</h2>
              <p className="favorite-muted">
                Магазин установил начало со следующего дня. Назначить товар можно сейчас, если выполнено условие участия
                и доступна смена. Скидка начнётся в 00:00 по времени магазина.
              </p>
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
    </Screen>
  );
}
