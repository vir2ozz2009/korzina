import type { Dispatch, SetStateAction } from "react";
import type { MaterialKind } from "../../../shared/contracts/materials";
import { materialLinksMessage } from "../../../shared/material-links";
import { BannerCrop } from "../../../ui/BannerCrop";
import { Dialog } from "../../../ui/Dialog";
import { Input } from "../../../ui/Input";
import { Sheet } from "../../../ui/Sheet";
import { StickyFooter } from "../../../ui/StickyFooter";
import { visual } from "../model";
import { CollectionCrop } from "./CollectionCrop";
import { MaterialEditor } from "./MaterialEditor";
import { CollectionPicker, ProductPicker } from "./MaterialPicker";
import { MaterialPreview } from "./MaterialPreview";
import type { useMaterialEditor } from "./useMaterialEditor";
export function MaterialOverlays({
  e,
  store,
  account,
  kind,
  storefront,
  nested,
  setNested,
  refresh,
  setRefresh,
  onRefresh,
  blocker,
}: {
  e: ReturnType<typeof useMaterialEditor>;
  store: string;
  account: string;
  kind: MaterialKind;
  storefront: string;
  nested: boolean;
  setNested: Dispatch<SetStateAction<boolean>>;
  refresh: boolean;
  setRefresh: Dispatch<SetStateAction<boolean>>;
  onRefresh?: () => void;
  blocker: { status: string; reset?: () => void; proceed?: () => void };
}) {
  const { draft, patch } = e;
  const preview = visual({ ...draft, photo: e.photo });
  return (
    <>
      {e.modal === "products" && (
        <ProductPicker
          store={store}
          selected={draft.products}
          onDone={(ids) => {
            patch({ products: ids });
            e.setModal("");
          }}
          onCancel={() => e.setModal("")}
        />
      )}
      {e.modal === "target-product" && (
        <ProductPicker
          store={store}
          selected={draft.targetId ? [draft.targetId] : []}
          single
          onDone={(ids) => void e.selectProduct(ids[0])}
          onCancel={() => e.setModal("")}
        />
      )}
      {e.modal === "target-collection" && (
        <CollectionPicker
          store={store}
          onDone={e.chooseTarget}
          onNew={() => {
            e.setModal("");
            setNested(true);
          }}
          onCancel={() => e.setModal("")}
        />
      )}
      {e.modal === "crop" && e.photo && (
        <Sheet
          open
          title={kind === "banners" ? "Кадр баннера" : "Кадр подборки"}
          form
          onOpenChange={(v) => {
            if (!v) e.setModal("");
          }}
        >
          {kind === "banners" ? (
            <BannerCrop
              material={preview}
              frameWidth={(Math.min(480, window.innerWidth) - 24) * (e.bannerCount === 1 ? 1 : 0.85)}
              onDone={(crop) => {
                patch({ crop });
                e.setModal("");
              }}
              onCancel={() => e.setModal("")}
            />
          ) : (
            <CollectionCrop
              src={preview.photo}
              crop={draft.crop}
              onDone={(crop) => {
                patch({ crop });
                e.setModal("");
              }}
              onCancel={() => e.setModal("")}
            />
          )}
        </Sheet>
      )}
      {e.preview && (
        <MaterialPreview onDenied={e.deny} store={store} data={e.preview} onClose={() => e.setPreview(undefined)} />
      )}
      {nested && (
        <MaterialEditor
          store={store}
          account={account}
          kind="collections"
          storefront={storefront}
          onSaved={(m) => {
            setNested(false);
            e.chooseTarget(m);
          }}
          onCancel={() => setNested(false)}
          frame={(children, footer, header) => (
            <Sheet
              open
              screen
              title={header?.title ?? "Новая подборка"}
              onOpenChange={(v) => {
                if (!v) header?.onBack();
              }}
            >
              {children}
              {footer && <StickyFooter>{footer}</StickyFooter>}
            </Sheet>
          )}
        />
      )}
      <Dialog
        open={!!e.leave || blocker.status === "blocked"}
        title="Выйти без сохранения?"
        description="Введённые изменения будут потеряны."
        confirm="Выйти без сохранения"
        onOpenChange={(v) => {
          if (!v) {
            e.setLeave(undefined);
            blocker.reset?.();
          }
        }}
        onConfirm={() => {
          if (e.leave) {
            const leave = e.leave;
            e.setLeave(undefined);
            leave();
          } else blocker.proceed?.();
        }}
      />
      <Dialog
        open={refresh}
        title="Обновить запись?"
        description="Несохранённый ввод будет заменён."
        confirm="Обновить"
        onOpenChange={setRefresh}
        onConfirm={() => {
          setRefresh(false);
          onRefresh?.();
        }}
      />
      <Dialog
        open={!!e.confirm}
        title={e.confirm === "delete" ? "Удалить?" : "Скрыть подборку?"}
        description={
          kind === "collections" && e.links.data?.links.length
            ? `${materialLinksMessage("collection", e.links.data.links.length)}: ${e.links.data.links.map((l) => l.title).join(", ")}`
            : "Действие потребуется подтвердить."
        }
        confirm={e.confirm === "delete" ? "Удалить" : "Скрыть"}
        loading={e.command.isPending}
        onOpenChange={(v) => {
          if (!v) e.setConfirm(undefined);
        }}
        onConfirm={() => e.change(e.confirm === "delete")}
      />
      {!!e.copyLink && (
        <Sheet
          open
          title="Скопировать ссылку"
          onOpenChange={(v) => {
            if (!v) e.setCopyLink("");
          }}
        >
          <Input label="Ссылка" value={e.copyLink} readOnly onFocus={(event) => event.target.select()} />
        </Sheet>
      )}
    </>
  );
}
