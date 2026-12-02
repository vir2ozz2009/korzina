import { ChevronRight } from "lucide-react";
import type { FavoriteProductTerms, FavoriteProgram } from "../../../shared/contracts/favorite-product";
import { HttpError } from "../../../shared/http-error";
import { Button } from "../../../ui/Button";
import { FavoriteMark } from "../../../ui/FavoriteMark";
import { StatusPill } from "../../../ui/StatusPill";
import { useProgram } from "../seller-api";
import { ChangedTerms } from "./ChangedTerms";
import { Conditions } from "./Conditions";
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
  if (q.error instanceof HttpError && [403, 404].includes(q.error.status)) return null;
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
  selectedNames,
  currency,
  timeZone,
  submit,
  back,
  busy,
  example = false,
}: {
  terms: FavoriteProductTerms;
  published: FavoriteProductTerms | null;
  selectedNames?: Record<string, string>;
  currency: string;
  timeZone: string;
  submit: () => void;
  back: () => void;
  busy: boolean;
  example?: boolean;
}) {
  return (
    <div className="favorite-summary">
      {published && <ChangedTerms before={published} after={terms} currency={currency} names={selectedNames} />}
      <div className={example ? "mb-4 mt-3" : "my-4"}>
        <Conditions {...{ terms, currency, timeZone }} />
      </div>
      {published && published.rateBps !== terms.rateBps && (
        <div className="favorite-notice">
          После публикации новый процент сразу применится к уже выбранным любимым товарам. Даты действия и смены
          сохранятся, оформленные заказы не изменятся
        </div>
      )}
      <div className={example ? "mt-4 grid gap-3" : "mt-4 grid gap-2"}>
        <Button full size="lg" disabled={busy} onClick={submit}>
          {published ? "Опубликовать новые условия" : "Опубликовать"}
        </Button>
        <Button full variant="secondary" onClick={back}>
          {example ? "Вернуться к настройкам" : "Назад"}
        </Button>
      </div>
    </div>
  );
}
