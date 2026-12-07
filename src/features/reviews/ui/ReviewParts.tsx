import { useEffect, useRef } from "react";
import type { PublicReview, Rating } from "../../../shared/contracts/reviews";
import { ratingLabel } from "../../../shared/reviews";
import { shopTimeZone } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { RatingStar } from "../../../ui/RatingStar";
import { Stars } from "../../../ui/RatingStars";
import type { useReviewCommand } from "../command";
export const reviewDate = (time: number) =>
  new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", timeZone: shopTimeZone }).format(time);
export function Reply({ text }: { text: string | null }) {
  return text ? (
    <div className="r143-reply grid gap-1.5 border-l-2 border-border py-0.5 pl-3 wrap-anywhere">
      <p className="text-label">Ответ магазина</p>
      <p className="text-body text-foreground-body">{text}</p>
    </div>
  ) : null;
}
export function PublicRow({ row }: { row: PublicReview }) {
  return (
    <article className="r143-public-row flex flex-col gap-2 border-b border-border pt-2.5 pb-4">
      <div className="r143-between flex min-w-0 items-center justify-between gap-3 [&>h3]:min-w-0 [&>h3]:flex-1">
        <h3 className="text-label">Покупатель</h3>
        <Stars value={row.stars} />
      </div>
      <p className="text-small text-muted-foreground">
        {row.pack} · {reviewDate(row.buyerUpdatedAt)}
      </p>
      <p className="r143-text whitespace-pre-wrap wrap-anywhere text-body text-foreground-body">{row.comment}</p>
      <Reply text={row.reply} />
    </article>
  );
}
export function RatingSummary({ rating }: { rating: Rating }) {
  return (
    <span className="r143-rating-summary inline-flex items-center gap-1.5 [&>svg]:shrink-0">
      {rating.enabled && rating.count > 0 && <RatingStar size={18} filled />}
      {ratingLabel(rating)}
    </span>
  );
}
export function ReviewError({
  command,
  onUpdated,
  onConfirmed,
}: {
  command: ReturnType<typeof useReviewCommand>;
  onUpdated?: () => void;
  onConfirmed?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (command.error) ref.current?.focus();
  }, [command.error]);
  if (!command.error && !command.pending && !command.unresolved) return null;
  return (
    <div
      className="r143-command-error grid gap-2.5 rounded-md bg-status-danger p-3 text-meta text-status-danger-foreground"
      ref={ref}
      role="alert"
      tabIndex={-1}
    >
      <p>
        {command.pending
          ? "Не удалось подтвердить результат"
          : command.error instanceof Error
            ? command.error.message
            : "Проверьте актуальное состояние"}
      </p>
      {command.pending && !command.unresolved && (
        <Button
          variant="secondary"
          disabled={command.busy}
          onClick={() =>
            void command.perform().then((ok) => {
              if (ok) onConfirmed?.();
            })
          }
        >
          Проверить
        </Button>
      )}
      {(command.conflict || command.unresolved) && (
        <Button variant="secondary" onClick={() => void command.update().then(onUpdated)}>
          Обновить
        </Button>
      )}
    </div>
  );
}
export function ReviewLoadError({ next = false, retry }: { next?: boolean; retry: () => void }) {
  return (
    <div className="r143-message flex flex-col items-center gap-3 px-2 py-6 text-center" role="status">
      <p>{next ? "Не удалось загрузить следующие отзывы" : "Не удалось загрузить отзывы"}</p>
      <Button variant="secondary" onClick={retry}>
        Повторить
      </Button>
    </div>
  );
}
