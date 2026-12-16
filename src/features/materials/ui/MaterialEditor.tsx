import { useBlocker } from "@tanstack/react-router";
import { Copy, Eye, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Material, MaterialKind } from "../../../shared/contracts/materials";
import { BannerCard } from "../../../ui/BannerCard";
import { BannerFields } from "../../../ui/BannerFields";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { CollectionCard } from "../../../ui/CollectionCard";
import { EmptyState } from "../../../ui/EmptyState";
import { bannerRail } from "../../../ui/material-classes";
import { StatusPill } from "../../../ui/StatusPill";
import type { CatalogFrame } from "../../seller";
import { count, visual } from "../model";
import { BannerActionFields } from "./BannerActionFields";
import { CollectionFields } from "./CollectionFields";
import { MaterialOverlays } from "./MaterialOverlays";
import { useMaterialEditor } from "./useMaterialEditor";
export function MaterialEditor({
  store,
  account,
  kind,
  initial,
  frame,
  onSaved,
  onCancel,
  onNewBanner,
  collectionId,
  storefront,
  onRefresh,
}: {
  store: string;
  account: string;
  kind: MaterialKind;
  initial?: Material;
  frame: CatalogFrame;
  onSaved: (m: Material) => void;
  onCancel: () => void;
  onNewBanner?: (id: string) => void;
  collectionId?: string;
  storefront: string;
  onRefresh?: () => void;
}) {
  const e = useMaterialEditor({ store, account, kind, initial, onSaved, collectionId });
  const [nested, setNested] = useState(false),
    [colorOpen, setColorOpen] = useState(false),
    [refresh, setRefresh] = useState(false);
  const blocker = useBlocker({
    enableBeforeUnload: e.dirty,
    shouldBlockFn: () => e.dirty && !nested && !colorOpen,
    withResolver: true,
  });
  const file = useRef<HTMLInputElement>(null);
  const preview = visual({ ...e.draft, photo: e.photo });
  const title =
    kind === "collections" ? (initial ? "Подборка" : "Новая подборка") : initial ? "Баннер" : "Новый баннер";
  const canPublish = !initial?.published || initial.expired;
  const url = new URL(`/collections/${encodeURIComponent(initial?.id ?? "")}`, storefront);
  const storeUrl = new URL(storefront);
  if (storeUrl.searchParams.has("shop")) url.searchParams.set("shop", storeUrl.searchParams.get("shop") ?? store);
  const body = (
    <div className="form14 -mx-3 -mt-3 space-y-3 p-3">
      {initial && (
        <StatusPill tone={initial.status === "Показывается" ? "success" : "neutral"}>{initial.status}</StatusPill>
      )}
      <section className="form-live pb-2 [&>.collection-tile]:mx-auto [&>.collection-tile]:w-26" aria-label="Живой вид">
        {kind === "banners" ? (
          <div className={bannerRail} data-single={e.bannerCount === 1}>
            <BannerCard
              material={preview}
              onOpen={() => void e.openPreview()}
              onFitChange={e.setFits}
              onAutoColorChange={e.setAutoColor}
            />
          </div>
        ) : (
          <CollectionCard material={preview} />
        )}
      </section>
      <fieldset disabled={e.busy || e.colorInvalid} className="min-w-0 space-y-3">
        {kind === "banners" ? (
          <BannerFields
            material={preview}
            autoColor={e.autoColor}
            onColorInvalid={e.setColorInvalid}
            onPickerOpen={setColorOpen}
            patch={(p) => {
              if (p.photo === "") e.patch({ photoId: null });
              else e.patch(p);
            }}
            fits={e.fits}
            count={count}
            error={e.error ?? ""}
            photoError={e.upload.isError}
            onPhoto={() => file.current?.click()}
            onCrop={() => e.setModal("crop")}
          />
        ) : (
          <CollectionFields
            draft={e.draft}
            patch={e.patch}
            products={e.products.data ?? []}
            onAdd={() => e.setModal("products")}
            onPhoto={() => file.current?.click()}
            onCrop={() => e.setModal("crop")}
            hasPhoto={!!e.photo}
            titleError={e.field === "title" ? e.error : undefined}
            error={e.field === "products" ? e.error : undefined}
          />
        )}
        <input
          ref={file}
          type="file"
          accept="image/*,.heic,.heif"
          className="hidden"
          aria-label="Фото материала"
          onChange={(event) => {
            const selected = event.target.files?.[0];
            if (selected) e.uploadFile(selected);
            event.target.value = "";
          }}
        />
        {kind === "banners" && (
          <BannerActionFields
            draft={e.draft}
            patch={e.patch}
            targetName={e.targetName}
            targetReason={e.targetReason}
            onTarget={() => e.setModal(e.draft.action === "product" ? "target-product" : "target-collection")}
          />
        )}
        <Button full variant="secondary" icon={<Eye size={20} />} onClick={() => void e.openPreview()}>
          Предпросмотр
        </Button>
        {initial && (
          <Card>
            {kind === "collections" && (
              <>
                <Button
                  full
                  variant="secondary"
                  onClick={() => {
                    if (e.dirty) e.setLeave(() => () => onNewBanner?.(initial.id));
                    else onNewBanner?.(initial.id);
                  }}
                >
                  Создать баннер
                </Button>
                {initial.published && (
                  <Button full variant="ghost" icon={<Copy size={18} />} onClick={() => void e.copy(url.href)}>
                    Скопировать ссылку
                  </Button>
                )}
              </>
            )}
            {initial.published && (
              <Button full variant="ghost" onClick={() => e.requestChange("hide")}>
                Скрыть
              </Button>
            )}
            <Button full variant="ghost" icon={<Trash2 size={18} />} onClick={() => e.requestChange("delete")}>
              Удалить
            </Button>
          </Card>
        )}
      </fieldset>
      {e.upload.isError && (
        <p role="alert">
          Не удалось загрузить фото.{" "}
          <Button variant="ghost" onClick={() => e.uploadFile()}>
            Повторить
          </Button>
        </p>
      )}
      {e.products.isError && (
        <p role="alert">
          Не удалось загрузить товары.{" "}
          <Button variant="ghost" onClick={() => void e.products.refetch()}>
            Повторить
          </Button>
        </p>
      )}
      {e.error && (
        <Card>
          <p role="alert" className="field-error text-small leading-5 text-status-danger-foreground">
            {e.error}
          </p>
          {onRefresh && (
            <Button variant="secondary" onClick={() => setRefresh(true)}>
              Обновить
            </Button>
          )}
        </Card>
      )}
      {e.command.attempt && (
        <Card>
          <p role="status">Проверяем сохранение</p>
          <Button
            loading={e.command.isPending}
            onClick={() =>
              e.command.mutate(undefined, {
                onSuccess: (m) => {
                  if ("id" in m) onSaved(m);
                  else if (initial) onSaved(initial);
                },
              })
            }
          >
            Повторить
          </Button>
        </Card>
      )}
      <MaterialOverlays
        e={e}
        store={store}
        account={account}
        kind={kind}
        storefront={storefront}
        nested={nested}
        setNested={setNested}
        refresh={refresh}
        setRefresh={setRefresh}
        onRefresh={onRefresh}
        blocker={blocker}
      />
    </div>
  );
  if (e.denied) return frame(<EmptyState title="Недостаточно прав" action="В кабинет" onAction={onCancel} />);
  return frame(
    body,
    <div className="flex gap-2">
      <Button
        full={!canPublish}
        className="flex-1 px-3"
        variant={canPublish ? "secondary" : "primary"}
        disabled={e.busy || e.colorInvalid}
        loading={e.command.isPending}
        onClick={() => e.save(false)}
      >
        Сохранить
      </Button>
      {canPublish && (
        <Button className="flex-1 px-3" disabled={e.busy || e.colorInvalid} onClick={() => e.save(true)}>
          Опубликовать
        </Button>
      )}
    </div>,
    { title, onBack: () => (e.dirty ? e.setLeave(() => onCancel) : onCancel()) },
  );
}
