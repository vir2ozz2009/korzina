import { ChevronRight } from "lucide-react";
import type { FavoriteProductTerms, FavoriteProgram } from "../../../shared/contracts/favorite-product";
import { HttpError } from "../../../shared/http-error";
import { fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { FavoriteMark } from "../../../ui/FavoriteMark";
import { StatusPill } from "../../../ui/StatusPill";
import { useProgram } from "../seller-api";
import { Conditions, Row } from "./Conditions";
import { Feedback } from "./Feedback";
export function Heading({ program: p }: { program: FavoriteProgram }) {
  return (
    <div className="program-heading">
      <h2>
        <FavoriteMark />
        Любимый товар
      </h2>
      <StatusPill tone={p.status === "active" ? "success" : "neutral"}>
        {p.status === "active"
          ? "Действует"
          : p.status === "disabled"
            ? "Отключена · выбор покупателей сохранён"
            : "Черновик · ещё не действует"}
      </StatusPill>
    </div>
  );
}
export function SellerFavoriteEntry({ store, account, open }: { store: string; account: string; open: () => void }) {
  const q = useProgram(store, account);
  if (q.error instanceof HttpError && [401, 403, 404].includes(q.error.status)) return null;
  return q.error ? (
    <Feedback error={q.error} retry={() => void q.refetch()} />
  ) : q.data ? (
    <button type="button" className="favorite-block w-full text-left" onClick={open}>
      <Heading program={q.data} />
      <p className="favorite-muted">Один выбранный товар со скидкой · условия задаёте вы</p>
      <span className="favorite-text-link">
        {q.data.published ? "Управлять программой" : "Настроить программу"}{" "}
        <ChevronRight size={16} className="inline" />
      </span>
    </button>
  ) : null;
}
export function PublishSummary({
  terms,
  published,
  currency,
  timeZone,
  submit,
  back,
  busy,
}: {
  terms: FavoriteProductTerms;
  published: FavoriteProductTerms | null;
  currency: string;
  timeZone: string;
  submit: () => void;
  back: () => void;
  busy: boolean;
}) {
  const scope = (t: FavoriteProductTerms) =>
    t.assortment.mode === "all" ? "Все" : `${t.assortment.productIds.length} товара`;
  return (
    <div className="favorite-summary">
      {published && (
        <Card>
          <h3 className="text-title-3">Было → станет</h3>
          <Row name="Скидка" value={`${fromBasisPoints(published.rateBps)}% → ${fromBasisPoints(terms.rateBps)}%`} />
          <Row name="Ассортимент" value={`${scope(published)} → ${scope(terms)}`} />
          <p className="favorite-muted">
            Начало, условие участия, срок и смена применятся при следующем подтверждении покупателя. Уже обещанные даты
            сохранятся.
          </p>
        </Card>
      )}
      <div className="my-4">
        <Conditions {...{ terms, currency, timeZone }} />
      </div>
      {published && published.rateBps !== terms.rateBps && (
        <div className="favorite-notice">
          После публикации новый процент сразу применится к уже выбранным любимым товарам. Даты действия и смены
          сохранятся, оформленные заказы не изменятся
        </div>
      )}
      <div className="mt-4 grid gap-2">
        <Button full size="lg" disabled={busy} onClick={submit}>
          {published ? "Опубликовать новые условия" : "Опубликовать"}
        </Button>
        <Button full variant="secondary" onClick={back}>
          Назад
        </Button>
      </div>
    </div>
  );
}
