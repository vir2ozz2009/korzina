import { Boxes, ExternalLink, Package, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useToast } from "../../../../app/shell/ToastProvider";
import type { SellerGroup, SellerGroupKind } from "../../../../shared/contracts/seller-catalog";
import { errorKind, HttpError } from "../../../../shared/http-error";
import { StatusPill } from "../../../../ui/StatusPill";
import { useCatalogCommand } from "../../catalog-api";
import { Row, Section } from "../SellerSections";
import { CatalogConflict } from "./CatalogConflict";
import { CatalogEditorFrame, type CatalogFrame } from "./CatalogEditorFrame";
import { CatalogGroupDelete } from "./CatalogGroupDelete";
import { CategoryFields } from "./CategoryFields";
import { GroupFields, useGroupDraft } from "./GroupFields";
import { useCatalogNav } from "./navigation";

export function GroupEditor({
  store,
  kind,
  canWrite,
  storefront,
  frame,
  initial,
  groups,
  showcase,
  reload,
}: {
  store: string;
  kind: SellerGroupKind;
  canWrite: boolean;
  storefront: string;
  frame: CatalogFrame;
  initial?: SellerGroup;
  groups: SellerGroup[];
  showcase?: boolean;
  reload?: () => Promise<void>;
}) {
  const nav = useCatalogNav(store);
  const category = kind === "categories";
  const parentId = showcase ? null : (initial?.parentId ?? nav.params.get("parent"));
  const draft = useGroupDraft(store, initial, parentId);
  const write = useCatalogCommand<{ group: SellerGroup }>(store);
  const remove = useCatalogCommand<{ transferred: number }>(store);
  const toast = useToast();
  const [nameError, setNameError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [needsTransfer, setNeedsTransfer] = useState(initial?.hasProducts ?? false);
  const [destination, setDestination] = useState<string | null>();
  const base = showcase ? "/seller/showcase/categories" : `/seller/${kind}`;
  const path = `/groups/${kind}${initial ? `/${encodeURIComponent(initial.id)}` : ""}`;
  const busy = write.isPending || remove.isPending;
  function save() {
    if (!draft.data.name) {
      setNameError("Введите название");
      return;
    }
    if (draft.photos.pending) {
      toast("Дождитесь загрузки фото");
      return;
    }
    setNameError("");
    write.mutate(
      { path, input: draft.data },
      {
        onSuccess: () => {
          toast("Сохранено");
          nav.leave(base, true);
        },
      },
    );
  }
  const retrySave = useRef(save);
  retrySave.current = save;
  useEffect(() => {
    if (write.error && errorKind(write.error) === "retry")
      toast("Не удалось сохранить", { label: "Повторить", run: () => retrySave.current() });
  }, [write.error, toast]);
  const conflict = write.error instanceof HttpError && write.error.code === "VERSION_CONFLICT";
  function deleteGroup() {
    if (!initial) return;
    remove.mutate(
      { path: `${path}/delete`, input: { revision: initial.revision, transferTo: destination } },
      {
        onSuccess: () => {
          toast(category ? "Категория удалена" : "Бренд удалён");
          nav.leave(base, true);
        },
        onError: (error) => {
          if (error instanceof HttpError && error.code === "NOT_EMPTY") setNeedsTransfer(true);
        },
      },
    );
  }

  return (
    <CatalogEditorFrame
      store={store}
      fallback={base}
      frame={frame}
      dirty={canWrite && draft.dirty}
      busy={busy}
      onSave={save}
      simple={showcase}
      canSave={canWrite}
      header={{
        title:
          draft.name.trim() ||
          (initial ? (category ? "Категория" : "Бренд") : category ? "Новая категория" : "Новый бренд"),
        status:
          initial && category ? (
            <StatusPill tone={initial.visible ? "success" : "neutral"}>
              {initial.visible ? "Показана на витрине" : "Скрыта"}
            </StatusPill>
          ) : undefined,
      }}
    >
      <div className={showcase ? "form-cat -mx-3 -mt-3 space-y-3 p-3" : "contents"}>
        {showcase ? (
          <CategoryFields draft={draft} initial={initial} disabled={!canWrite || busy} error={nameError} />
        ) : (
          <GroupFields draft={draft} kind={kind} disabled={!canWrite || busy} error={nameError} />
        )}
        {conflict && (
          <CatalogConflict
            busy={busy}
            refresh={async () => {
              await reload?.();
              write.reset();
            }}
          />
        )}
        {write.error && !conflict && errorKind(write.error) !== "retry" && (
          <p role="alert" className="text-status-danger-foreground">
            {write.error.message}
          </p>
        )}
        {initial && (
          <Section title="Действия" className="smm-editor-actions">
            {!showcase && category && (
              <Row
                title="Подкатегории"
                Icon={Boxes}
                onClick={() => nav.open(base, { parent: initial.id })}
                disabled={busy}
              />
            )}
            {!showcase && (
              <>
                <Row
                  title={category ? "Товары категории" : "Товары бренда"}
                  Icon={Package}
                  disabled={busy}
                  onClick={() =>
                    nav.open("/seller/products", category ? { category: initial.id } : { brand: initial.id })
                  }
                />
                {initial.onStorefront && draft.visible && (
                  <Row
                    title="Посмотреть на витрине"
                    Icon={ExternalLink}
                    disabled={busy}
                    onClick={() =>
                      window.open(
                        new URL(`/${category ? "c" : "b"}/${encodeURIComponent(initial.id)}`, storefront),
                        "_blank",
                        "noopener,noreferrer",
                      )
                    }
                  />
                )}
              </>
            )}
            {showcase && canWrite && (
              <Row
                title={initial.visible ? "Скрыть" : "Показать"}
                Icon={Boxes}
                disabled={busy}
                onClick={() =>
                  write.mutate(
                    {
                      path,
                      input: {
                        name: initial.name,
                        visible: !initial.visible,
                        parentId: null,
                        photo: initial.photo ? { id: initial.photo.id } : null,
                        expectedRevision: initial.revision,
                      },
                    },
                    { onSuccess: () => nav.leave(base, true) },
                  )
                }
              />
            )}
            {canWrite && (
              <Row
                title={showcase ? "Удалить" : category ? "Удалить категорию" : "Удалить бренд"}
                Icon={Trash2}
                tone="danger"
                disabled={busy}
                onClick={() => setDeleting(true)}
              />
            )}
          </Section>
        )}
        {deleting && initial && (
          <CatalogGroupDelete
            category={category}
            initial={initial}
            groups={groups}
            needsTransfer={needsTransfer}
            destination={destination}
            busy={busy}
            error={remove.error?.message}
            close={() => setDeleting(false)}
            select={setDestination}
            confirm={deleteGroup}
          />
        )}
      </div>
    </CatalogEditorFrame>
  );
}
