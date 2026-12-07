import { useQuery } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { PrivateReview, ReviewSettings } from "../../../shared/contracts/reviews";
import { codePoints } from "../../../shared/contracts/reviews";
import { errorKind } from "../../../shared/http-error";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { Stars } from "../../../ui/RatingStars";
import { Sheet } from "../../../ui/Sheet";
import { StickyFooter } from "../../../ui/StickyFooter";
import { TextArea } from "../../../ui/TextArea";
import { useReviewAccess } from "../access";
import { reviewRequest, sellerReviewKey } from "../api";
import { useReviewCommand } from "../command";
import { Reply, ReviewError, ReviewLoadError, reviewDate } from "./ReviewParts";
export function SellerReview({
  store,
  account,
  id,
  settings,
  close,
}: {
  store: string;
  account: string;
  id: string;
  settings?: ReviewSettings;
  close: () => void;
}) {
  const allowed = useReviewAccess(store);
  const query = useQuery({
    queryKey: [...sellerReviewKey(store, account), "review", id],
    retry: false,
    enabled: allowed,
    queryFn: ({ signal }) =>
      reviewRequest(store)<PrivateReview>(`/${encodeURIComponent(id)}`, undefined, undefined, signal),
  });
  const row = query.data,
    trigger = useRef(document.activeElement as HTMLElement | null);
  const [answer, setAnswer] = useState<string>(),
    [confirm, setConfirm] = useState("");
  const command = useReviewCommand(`seller:${store}:${account}:review`, reviewRequest(store), store);
  const dirty = answer !== undefined && answer !== (row?.reply ?? "");
  const blocker = useBlocker({
    shouldBlockFn: () => dirty || command.busy,
    enableBeforeUnload: dirty || command.busy,
    withResolver: true,
  });
  const requestClose = () => {
    if (command.busy) return;
    if (dirty) setConfirm("discard");
    else if (answer !== undefined) setAnswer(undefined);
    else close();
  };
  const change = async (
    input: { action: "reply"; reply: string | null } | { action: "visibility"; hidden: boolean },
  ) => {
    if (!row) return;
    if (await command.perform({ ...input, id: row.id, expectedVersion: row.version })) setAnswer(undefined);
  };
  if (!allowed) return <p role="alert">Нет доступа к отзывам</p>;
  return (
    <>
      <Sheet
        open
        title={answer !== undefined ? "Ответ магазина" : "Отзыв"}
        onOpenChange={(v) => {
          if (!v) requestClose();
        }}
        onBack={answer !== undefined ? requestClose : undefined}
        form={answer !== undefined}
        returnFocus={trigger}
      >
        {query.isError ? (
          errorKind(query.error) === "access" ? (
            <p>Нет доступа к отзывам</p>
          ) : (
            <ReviewLoadError retry={() => void query.refetch()} />
          )
        ) : (
          row && (
            <div className="r143-stack flex min-w-0 flex-col gap-3 r143-review pb-2 [&>.sticky]:-mx-5 [&>.sticky]:px-5 [&>.sticky]:bottom-0">
              <div>
                <h3 className="text-title-3">{row.name}</h3>
                <p className="text-meta text-muted-foreground">
                  {row.pack} · {reviewDate(row.buyerUpdatedAt)}
                </p>
              </div>
              <Stars value={row.stars} />
              {row.comment ? (
                <>
                  <p className="r143-text whitespace-pre-wrap wrap-anywhere">{row.comment}</p>
                  <p className="text-small text-muted-foreground">
                    {!settings?.enabled || !settings.comments || row.hidden ? "Комментарий скрыт" : "Комментарий виден"}
                  </p>
                  {settings && (!settings.enabled || !settings.comments) && (
                    <p className="text-small text-muted-foreground">
                      {!settings.enabled ? "Отзывы выключены магазином" : "Комментарии видны только магазину"}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-meta text-muted-foreground">Без комментария</p>
              )}
              {answer !== undefined ? (
                <>
                  <TextArea
                    label="Ответ магазина"
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    error={codePoints(answer) > 1000 ? "Не больше 1000 символов" : undefined}
                  />
                  <p className="text-small text-muted-foreground">{codePoints(answer)} / 1000</p>
                  <ReviewError
                    command={command}
                    onConfirmed={() => setAnswer(undefined)}
                    onUpdated={() => setAnswer(undefined)}
                  />
                  <StickyFooter>
                    <Button
                      full
                      disabled={!answer.trim() || !dirty || codePoints(answer) > 1000 || command.locked}
                      loading={command.busy}
                      onClick={() => void change({ action: "reply", reply: answer.trim() })}
                    >
                      Сохранить
                    </Button>
                  </StickyFooter>
                </>
              ) : (
                row.comment && (
                  <>
                    <Button
                      full
                      variant="secondary"
                      disabled={command.locked}
                      onClick={() => void change({ action: "visibility", hidden: !row.hidden })}
                    >
                      {row.hidden ? "Показать комментарий" : "Скрыть комментарий"}
                    </Button>
                    <p className="text-small text-muted-foreground">
                      Магазин может скрыть комментарий, но звёзды остаются в рейтинге
                    </p>
                    <Reply text={row.reply} />
                    <Button full variant="soft" disabled={command.locked} onClick={() => setAnswer(row.reply ?? "")}>
                      {row.reply ? "Изменить ответ" : "Ответить"}
                    </Button>
                    {row.reply && (
                      <Button full variant="ghost" disabled={command.locked} onClick={() => setConfirm("remove")}>
                        Убрать ответ
                      </Button>
                    )}
                    <ReviewError
                      command={command}
                      onConfirmed={() => setAnswer(undefined)}
                      onUpdated={() => setAnswer(undefined)}
                    />
                  </>
                )
              )}
            </div>
          )
        )}
      </Sheet>
      <Dialog
        open={!!confirm || blocker.status === "blocked"}
        onOpenChange={(v) => {
          if (!v) {
            setConfirm("");
            blocker.reset?.();
          }
        }}
        title={confirm === "remove" ? "Убрать ответ?" : "Есть несохранённые изменения"}
        description={confirm === "remove" ? "Ответ магазина будет удалён." : "Выйти без сохранения?"}
        confirm={confirm === "remove" ? "Убрать" : "Выйти"}
        onConfirm={() => {
          setConfirm("");
          if (confirm === "remove") void change({ action: "reply", reply: null });
          else if (blocker.status === "blocked") blocker.proceed?.();
          else setAnswer(undefined);
        }}
      />
    </>
  );
}
