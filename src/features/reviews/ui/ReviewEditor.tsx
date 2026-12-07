import { useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { OwnReviews, PrivateReview } from "../../../shared/contracts/reviews";
import { codePoints } from "../../../shared/contracts/reviews";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { Stars } from "../../../ui/RatingStars";
import { Sheet } from "../../../ui/Sheet";
import { StickyFooter } from "../../../ui/StickyFooter";
import { TextArea } from "../../../ui/TextArea";
import { useReviewAccess } from "../access";
import { reviewRequest, reviewsKey } from "../api";
import { useReviewCommand } from "../command";
import { ReviewError } from "./ReviewParts";
export function ReviewEditor({
  number,
  line,
  name,
  pack,
  own,
  settings,
  close,
}: {
  number: number;
  line: string;
  name: string;
  pack: string;
  own?: PrivateReview;
  settings: OwnReviews["settings"];
  close: () => void;
}) {
  const allowed = useReviewAccess();
  const [stars, setStars] = useState(own?.stars ?? 0),
    [text, setText] = useState(own?.comment ?? ""),
    [confirm, setConfirm] = useState("");
  const client = useQueryClient();
  const trigger = useRef(document.activeElement as HTMLElement | null);
  const command = useReviewCommand(`buyer:${number}`, reviewRequest());
  const dirty = stars !== (own?.stars ?? 0) || text !== (own?.comment ?? "") || (!!own && pack !== own.pack);
  const blocker = useBlocker({
    shouldBlockFn: () => dirty || command.busy,
    enableBeforeUnload: dirty || command.busy,
    withResolver: true,
  });
  const requestClose = () => {
    if (command.busy) return;
    if (dirty) setConfirm("discard");
    else close();
  };
  const count = codePoints(text),
    save = async () => {
      if (
        await command.perform({
          action: "save",
          order: number,
          line,
          stars,
          comment: text,
          expectedVersion: own?.version ?? null,
        })
      )
        close();
    };
  if (!allowed) return <p role="alert">Войдите в магазин</p>;
  return (
    <>
      <Sheet
        open
        title={own ? "Ваш отзыв" : "Оценить товар"}
        onOpenChange={(v) => {
          if (!v) requestClose();
        }}
        form
        returnFocus={trigger}
      >
        <div className="r143-stack flex min-w-0 flex-col gap-3 r143-editor pb-2 [&>.sticky]:-mx-5 [&>.sticky]:px-5 [&>.sticky]:bottom-0">
          <div>
            <h3 className="text-title-3">{name}</h3>
            <p className="text-meta text-muted-foreground">{pack}</p>
          </div>
          <Stars value={stars} onChange={setStars} />
          <TextArea
            label="Комментарий — необязательно"
            value={text}
            onChange={(e) => setText(e.target.value)}
            error={count > 2000 ? "Не больше 2000 символов" : undefined}
          />
          {count >= 1800 && (
            <p className="text-small text-muted-foreground" aria-live="polite">
              {count} / 2000
            </p>
          )}
          {(!settings.comments || own?.hidden) && (
            <p className="text-small text-muted-foreground">Комментарий увидит только магазин</p>
          )}
          {own?.reply && (
            <p className="text-small text-muted-foreground">Если изменить комментарий, ответ магазина будет убран</p>
          )}
          <ReviewError
            command={command}
            onConfirmed={close}
            onUpdated={() => {
              const row = client
                .getQueryData<OwnReviews>([...reviewsKey, "own", number])
                ?.items.find((r) => r.productId === own?.productId);
              setStars(row?.stars ?? 0);
              setText(row?.comment ?? "");
            }}
          />
          <StickyFooter>
            <Button
              full
              disabled={!stars || !dirty || count > 2000 || !settings.enabled || command.locked}
              loading={command.busy}
              onClick={() => void save()}
            >
              {own ? "Сохранить" : "Отправить"}
            </Button>
          </StickyFooter>
          {own && (
            <Button full variant="ghost" disabled={command.locked} onClick={() => setConfirm("delete")}>
              Удалить отзыв
            </Button>
          )}
        </div>
      </Sheet>
      <Dialog
        open={!!confirm || blocker.status === "blocked"}
        title={confirm === "delete" ? "Удалить отзыв?" : "Есть несохранённые изменения"}
        description={
          confirm === "delete" ? "Оценка, комментарий и ответ магазина будут удалены." : "Выйти без сохранения?"
        }
        confirm={confirm === "delete" ? "Удалить" : "Выйти"}
        onOpenChange={(v) => {
          if (!v) {
            setConfirm("");
            blocker.reset?.();
          }
        }}
        onConfirm={() => {
          if (confirm === "delete" && own) {
            setConfirm("");
            void command.perform({ action: "delete", id: own.id, expectedVersion: own.version }).then((ok) => {
              if (ok) close();
            });
          } else if (blocker.status === "blocked") blocker.proceed?.();
          else close();
        }}
      />
    </>
  );
}
