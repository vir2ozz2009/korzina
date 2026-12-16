import { ArrowUp, Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { readChatDraft, writeChatDraft } from "../../../shared/chat-drafts";
import { errorKind } from "../../../shared/http-error";
import { Button } from "../../../ui/Button";
import { IconButton } from "../../../ui/IconButton";
import { Input } from "../../../ui/Input";
import { useApplicationMessage } from "../../made-to-order";
import { useUpload } from "../../media";
import { sellerSessionHeaders } from "../../seller";
import { useSendChat } from "../api";

export function ChatComposer({
  number,
  store,
  draftKey,
  applicationId,
}: {
  number: number;
  store?: string;
  draftKey: string;
  applicationId?: string;
}) {
  const [draft, setDraft] = useState(() => readChatDraft(draftKey));
  const upload = useUpload(!!store, store ? { store, headers: sellerSessionHeaders() } : undefined);
  const orderSend = useSendChat(number, store);
  const appSend = useApplicationMessage(applicationId ?? "", store);
  const send = applicationId ? appSend : orderSend;
  const fileInput = useRef<HTMLInputElement>(null);
  const current = useRef<{ file: File; key: string; controller: AbortController }>(undefined);
  useEffect(() => () => current.current?.controller.abort(), []);
  const pending = send.isPending || upload.isPending;
  const length = Array.from(draft.text.trim()).length;
  const update = (next: typeof draft) => {
    setDraft(next);
    writeChatDraft(draftKey, next);
  };
  async function attach(attempt: NonNullable<typeof current.current>) {
    try {
      const media = await upload.mutateAsync({
        ...attempt,
        purpose: "chat",
        signal: attempt.controller.signal,
        onProgress: () => {},
        onPrepared: () => {},
      });
      update({ ...draft, mediaId: media.id, attempt: undefined });
    } catch {
      /* The upload key remains available for retry. */
    }
  }
  function submit() {
    const body = { text: draft.text.trim() || undefined, mediaId: draft.mediaId };
    const attempt = draft.attempt ?? { body, command: crypto.randomUUID() };
    update({ ...draft, attempt });
    send.mutate(attempt, {
      onSuccess: () => {
        setDraft({ text: "" });
        writeChatDraft(draftKey);
      },
      onError: (error) => {
        if (errorKind(error) !== "retry") update({ ...draft, attempt: undefined });
      },
    });
  }
  return (
    <div className="composer-area">
      <form
        className="chat-composer"
        onSubmit={(event) => {
          event.preventDefault();
          if (!pending && length <= 1000 && (length || draft.mediaId)) submit();
        }}
      >
        <IconButton
          type="button"
          className="text-muted-foreground"
          aria-label={draft.mediaId ? "Заменить фото" : "Прикрепить фото"}
          disabled={pending}
          onClick={() => fileInput.current?.click()}
        >
          <Camera size={22} />
        </IconButton>
        <div className="grow [&_label]:sr-only">
          <Input
            label="Сообщение"
            placeholder="Сообщение"
            disabled={pending}
            error={length > 1000 ? "Сообщение слишком длинное" : undefined}
            value={draft.text}
            onChange={(event) => {
              send.reset();
              update({ ...draft, text: event.target.value, attempt: undefined });
            }}
          />
        </div>
        <IconButton
          type="submit"
          className="send-button"
          aria-label={draft.attempt ? "Проверить отправку" : "Отправить"}
          disabled={pending || length > 1000 || (!length && !draft.mediaId)}
        >
          <ArrowUp size={21} />
        </IconButton>
      </form>
      <input
        type="file"
        hidden
        ref={fileInput}
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.currentTarget.value = "";
          if (file) {
            current.current = { file, key: crypto.randomUUID(), controller: new AbortController() };
            void attach(current.current);
          }
        }}
      />
      {upload.error && <p role="alert">Не удалось загрузить фото. {upload.error.message}</p>}
      {send.error && (
        <p role="alert">{errorKind(send.error) === "retry" ? "Не удалось проверить отправку" : send.error.message}</p>
      )}
      {(draft.mediaId || (upload.error && current.current)) && (
        <div className="flex flex-wrap items-center gap-2">
          {draft.mediaId && (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => update({ ...draft, mediaId: undefined, attempt: undefined })}
            >
              Убрать фото
            </Button>
          )}
          {upload.error && current.current && (
            <Button
              variant="ghost"
              onClick={() => {
                if (current.current) void attach(current.current);
              }}
            >
              Повторить загрузку
            </Button>
          )}
        </div>
      )}
      {upload.isPending && <p role="status">Загружаем фото…</p>}
    </div>
  );
}
