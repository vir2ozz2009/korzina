import { useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { useState } from "react";
import type { ReviewSettings as Settings } from "../../../shared/contracts/reviews";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { Switch } from "../../../ui/Switch";
import { reviewRequest, sellerReviewKey } from "../api";
import { useReviewCommand } from "../command";
import { ReviewError } from "./ReviewParts";
export function ReviewSettings({ store, account, settings }: { store: string; account: string; settings: Settings }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState(settings),
    command = useReviewCommand(`seller:${store}:${account}:settings`, reviewRequest(store), store);
  const dirty = draft.enabled !== settings.enabled || draft.comments !== settings.comments;
  const blocker = useBlocker({
    shouldBlockFn: () => dirty || command.busy,
    enableBeforeUnload: dirty || command.busy,
    withResolver: true,
  });
  return (
    <>
      <Switch
        aria-describedby="r143-reviews-hint"
        label="Отзывы покупателей"
        checked={draft.enabled}
        disabled={command.busy}
        onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
      />
      <p id="r143-reviews-hint" className="text-small text-muted-foreground">
        {draft.enabled ? "Купившие ставят оценки — рейтинг виден всем" : "Рейтинга на витрине нет, история сохранится"}
      </p>
      <Switch
        aria-describedby="r143-comments-hint"
        label="Показывать комментарии"
        checked={draft.comments}
        disabled={!draft.enabled || command.busy}
        onChange={(e) => setDraft({ ...draft, comments: e.target.checked })}
      />
      <p id="r143-comments-hint" className="text-small text-muted-foreground">
        {draft.comments ? "Купившие пишут отзывы — их видят все" : "Купившие пишут отзывы — их видите только вы"}
      </p>
      <ReviewError
        command={command}
        onUpdated={() => {
          const latest = client.getQueryData<Settings>([...sellerReviewKey(store, account), "settings"]);
          if (latest) setDraft(latest);
        }}
      />
      <Button
        full
        disabled={!dirty || command.locked}
        loading={command.busy}
        onClick={() =>
          void command
            .perform({
              action: "settings",
              enabled: draft.enabled,
              comments: draft.comments,
              expectedVersion: draft.version,
            })
            .then((ok) => {
              if (ok) {
                const latest = client.getQueryData<Settings>([...sellerReviewKey(store, account), "settings"]);
                if (latest) setDraft(latest);
              }
            })
        }
      >
        Сохранить
      </Button>
      <Dialog
        open={blocker.status === "blocked"}
        onOpenChange={(v) => {
          if (!v) blocker.reset?.();
        }}
        title="Есть несохранённые изменения"
        description="Выйти без сохранения?"
        confirm="Выйти"
        onConfirm={() => blocker.proceed?.()}
      />
    </>
  );
}
