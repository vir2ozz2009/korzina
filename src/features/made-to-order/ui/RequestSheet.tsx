import { ImagePlus, X } from "lucide-react";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { readChatDraft, writeChatDraft } from "../../../shared/chat-drafts";
import type { CatalogImage } from "../../../shared/contracts/catalog";
import { errorKind } from "../../../shared/http-error";
import { shopKey } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { IconButton } from "../../../ui/IconButton";
import { ProductImage } from "../../../ui/ProductImage";
import { Sheet } from "../../../ui/Sheet";
import { StickyFooter } from "../../../ui/StickyFooter";
import { TextArea } from "../../../ui/TextArea";
import { ContactSheet, startContactLogin, useContact } from "../../contact";
import { useUpload } from "../../media";
import { existingApplication, useApplicationCommand } from "../api";
import { DraftPhoto } from "./DraftPhoto";
export function RequestSheet({
  id,
  name,
  image,
  returnFocus,
  close,
  onCreated,
}: {
  id: string;
  name: string;
  image: CatalogImage | null;
  returnFocus: RefObject<HTMLButtonElement | null>;
  close: () => void;
  onCreated: (id: string) => void;
}) {
  const contact = useContact(),
    [login, setLogin] = useState(false),
    file = useRef<HTMLInputElement>(null);
  const owner = contact.data && "draftOwner" in contact.data ? contact.data.draftOwner : "guest";
  const draftKey = `application:${shopKey}:${owner}:${id}`;
  const [draft, setDraft] = useState(() => readChatDraft(draftKey));
  const created = useRef(onCreated);
  created.current = onCreated;
  const previousKey = useRef(draftKey);
  useEffect(() => {
    if (previousKey.current !== draftKey) {
      const prior = readChatDraft(previousKey.current);
      const next = readChatDraft(draftKey);
      setDraft(next.text ? next : prior);
      writeChatDraft(draftKey, next.text ? next : prior);
      writeChatDraft(previousKey.current);
      previousKey.current = draftKey;
    }
  }, [draftKey]);
  const send = useApplicationCommand<{ productId: string; text: string; mediaId?: string }, { id: string }>(
    "applications",
  );
  const upload = useUpload(false);
  const known = contact.data?.telegramLinked;
  useEffect(() => {
    if (known === false) {
      startContactLogin();
      setLogin(true);
    }
  }, [known]);
  useEffect(() => {
    if (known)
      void existingApplication(id)
        .then((found) => {
          if (found) created.current(found);
        })
        .catch(() => {});
  }, [id, known]);
  const uncertain = !!draft.attempt || (!!send.error && errorKind(send.error) === "retry");
  const pending = send.isPending || upload.isPending;
  const [expired, setExpired] = useState(false);
  const expiredPhoto = useCallback(() => {
    setExpired(true);
    setDraft((current) => {
      const next = { ...current, mediaId: undefined, attempt: undefined };
      writeChatDraft(draftKey, next);
      return next;
    });
  }, [draftKey]);
  function update(next: typeof draft) {
    setDraft(next);
    writeChatDraft(draftKey, next);
  }
  return (
    <>
      <Sheet
        open
        title="На заказ"
        returnFocus={returnFocus}
        onOpenChange={(value) => {
          if (!value) close();
        }}
        form
      >
        <div className="made-order">
          <div className="stack m-request">
            <div className="flex-row">
              <ProductImage image={image} alt={name} className="thumb" />
              <strong>{name}</strong>
            </div>
            <p>Магазин ответит в чате</p>
            <TextArea
              label="Опишите, что нужно"
              hideLabel
              placeholder="Опишите, что нужно"
              counterFrom={900}
              maxLength={1000}
              value={draft.text}
              disabled={pending || uncertain}
              onChange={(event) => update({ ...draft, text: event.target.value })}
            />
            <input
              ref={file}
              type="file"
              hidden
              accept="image/*,.heic,.heif"
              onChange={(event) => {
                const photo = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (photo)
                  upload.mutate(
                    {
                      file: photo,
                      signal: new AbortController().signal,
                      key: crypto.randomUUID(),
                      purpose: "chat",
                      onProgress: () => {},
                      onPrepared: () => {},
                    },
                    { onSuccess: (media) => update({ ...draft, mediaId: media.id }) },
                  );
              }}
            />
            {draft.mediaId && (
              <div className="attachment">
                <DraftPhoto id={draft.mediaId} onExpired={expiredPhoto} />
                <button
                  type="button"
                  className="link grow"
                  disabled={pending || uncertain}
                  onClick={() => file.current?.click()}
                >
                  Заменить фото
                </button>
                <IconButton
                  aria-label="Удалить фото"
                  disabled={pending || uncertain}
                  onClick={() => update({ ...draft, mediaId: undefined })}
                >
                  <X size={20} />
                </IconButton>
              </div>
            )}
            {!draft.mediaId && (
              <Button
                variant="secondary"
                icon={<ImagePlus size={20} />}
                disabled={pending || uncertain}
                onClick={() => {
                  if (!known) {
                    startContactLogin();
                    setLogin(true);
                  } else file.current?.click();
                }}
              >
                Добавить фото
              </Button>
            )}
            {expired && (
              <p className="error" role="alert">
                Добавьте фото ещё раз
              </p>
            )}
            {upload.error && (
              <p className="error" role="alert">
                Не удалось загрузить фото. {upload.error.message}
              </p>
            )}
            {send.error && (
              <p className="error" role="alert">
                {send.error.message}
              </p>
            )}
            <StickyFooter>
              {" "}
              <Button
                full
                disabled={pending || !draft.text.trim() || contact.isPending}
                loading={pending}
                onClick={() => {
                  if (!known) {
                    startContactLogin();
                    setLogin(true);
                    return;
                  }
                  const body = draft.attempt?.body ?? {
                    text: draft.text.trim(),
                    ...(draft.mediaId && { mediaId: draft.mediaId }),
                  };
                  const attempt = draft.attempt ?? { body, command: crypto.randomUUID() };
                  update({ ...draft, attempt });
                  send.mutate(
                    { productId: id, text: body.text ?? "", mediaId: body.mediaId, commandKey: attempt.command },
                    {
                      onSuccess: (result) => {
                        writeChatDraft(draftKey);
                        onCreated(result.id);
                      },
                      onError: (error) => {
                        if (errorKind(error) !== "retry") update({ ...draft, attempt: undefined });
                      },
                    },
                  );
                }}
              >
                {uncertain ? "Проверить отправку" : "Отправить"}
              </Button>
            </StickyFooter>
          </div>
        </div>
      </Sheet>
      <ContactSheet
        mode={login ? "telegram" : undefined}
        close={() => {
          setLogin(false);
          void contact.refetch();
        }}
      />
    </>
  );
}
