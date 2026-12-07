import { useRef, useState } from "react";
import type { OrderLine } from "../../../shared/contracts/order-changes";
import { orderLineKey } from "../../../shared/contracts/order-changes";
import { errorKind } from "../../../shared/http-error";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { RatingStar } from "../../../ui/RatingStar";
import { Stars } from "../../../ui/RatingStars";
import { useReviewAccess } from "../access";
import { reviewRequest, useOwnReviews } from "../api";
import { useReviewCommand } from "../command";
import { ReviewEditor } from "./ReviewEditor";
import { Reply, ReviewError, ReviewLoadError } from "./ReviewParts";
export function OrderReview({ number, line }: { number: number; line: OrderLine }) {
  const allowed = useReviewAccess();
  const query = useOwnReviews(number, allowed),
    data = query.data,
    own = data?.items.find((r) => r.productId === line.productId);
  const [editing, setEditing] = useState(false),
    [remove, setRemove] = useState(false);
  const ref = useRef<HTMLElement | null>(null),
    command = useReviewCommand(`buyer:${number}`, reviewRequest());
  const close = () => {
    setEditing(false);
    requestAnimationFrame(() => ref.current?.focus());
  };
  if (!allowed) return null;
  if (query.isError)
    return errorKind(query.error) === "access" ? null : <ReviewLoadError retry={() => void query.refetch()} />;
  if (!data || (!data.eligible && !own)) return null;
  return (
    <section
      ref={ref}
      className="r143-order-review flex flex-col items-stretch gap-2.5 border-t border-border pt-3 [&>button]:self-start"
      aria-label="Ваш отзыв о товаре"
      tabIndex={-1}
    >
      {own ? (
        <>
          <div className="r143-between flex min-w-0 items-center justify-between gap-3 [&>h3]:min-w-0 [&>h3]:flex-1">
            <h3 className="text-label">Ваш отзыв</h3>
            <Stars value={own.stars} />
          </div>
          {own.comment && <p className="r143-text whitespace-pre-wrap wrap-anywhere text-body">{own.comment}</p>}
          <Reply text={own.reply} />
          <p className="text-small text-muted-foreground">{own.publicationStatus}</p>
          <div className="r143-wrap flex flex-wrap items-center gap-2">
            {data.settings.enabled && data.eligible && (
              <Button variant="soft" onClick={() => setEditing(true)}>
                Изменить отзыв
              </Button>
            )}
            <Button variant="ghost" onClick={() => setRemove(true)} disabled={command.locked}>
              Удалить отзыв
            </Button>
          </div>
        </>
      ) : data.settings.enabled ? (
        <>
          <p className="text-meta text-muted-foreground">Как вам товар?</p>
          <Button variant="soft" icon={<RatingStar size={18} />} onClick={() => setEditing(true)}>
            Оценить
          </Button>
        </>
      ) : (
        <p className="text-meta text-muted-foreground">Отзывы выключены магазином</p>
      )}
      <ReviewError command={command} />
      {editing && (
        <ReviewEditor
          number={number}
          line={orderLineKey(line)}
          name={line.name}
          pack={line.unit}
          own={own}
          settings={data.settings}
          close={close}
        />
      )}
      <Dialog
        open={remove}
        onOpenChange={setRemove}
        title="Удалить отзыв?"
        description="Оценка, комментарий и ответ магазина будут удалены."
        confirm="Удалить"
        onConfirm={() => {
          setRemove(false);
          if (own) void command.perform({ action: "delete", id: own.id, expectedVersion: own.version });
        }}
      />
    </section>
  );
}
