import type { FavoriteProductTerms, FavoriteProgram } from "../../../shared/contracts/favorite-product";
import { Button } from "../../../ui/Button";
import { FavoriteMark } from "../../../ui/FavoriteMark";
import { StatusPill } from "../../../ui/StatusPill";
import { ChangedTerms } from "./ChangedTerms";
import { Conditions } from "./Conditions";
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
