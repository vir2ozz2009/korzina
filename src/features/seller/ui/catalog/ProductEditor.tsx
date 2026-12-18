import { useEffect, useRef } from "react";
import type { SellerProduct } from "../../../../shared/contracts/seller-catalog";
import { errorKind, HttpError } from "../../../../shared/http-error";
import { StatusPill } from "../../../../ui/StatusPill";
import { CatalogConflict } from "./CatalogConflict";
import { CatalogEditorFrame, type CatalogFrame } from "./CatalogEditorFrame";
import { CatalogPhotoSection } from "./CatalogPhotoSection";
import { CatalogProductDelete } from "./CatalogProductDelete";
import { catalogStatus } from "./CatalogProductsChrome";
import { GroupPicker } from "./GroupPicker";
import { ProductEditorActions } from "./ProductEditorActions";
import { ProductStatusFields, ProductTextFields } from "./ProductFields";
import { ProductRecommendations } from "./ProductRecommendations";
import { ProductSalePrompt } from "./ProductSalePrompt";
import { ProductStockPrompt } from "./ProductStockPrompt";
import { ProductVariantEditor, ProductVariants } from "./ProductVariants";
import { useProductEditor } from "./useProductEditor";

function variantsUnchanged(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function ProductEditor({
  store,
  currency,
  canWrite,
  storefront,
  initial,
  frame,
  promoZone,
  reload,
}: {
  store: string;
  currency: string;
  canWrite: boolean;
  storefront: string;
  initial?: SellerProduct;
  frame: CatalogFrame;
  promoZone?: string;
  reload?: () => Promise<SellerProduct | undefined>;
}) {
  const editor = useProductEditor(store, currency, canWrite, initial);
  const {
    nav,
    baseline,
    setBaseline,
    text,
    setVariants,
    editing,
    setPause,
    modal,
    setModal,
    error,
    partial,
    photos,
    categories,
    brands,
    save,
    saveMessage,
    toast,
    busy,
    disabled,
    dirty,
    patchText,
    pickStatus,
    saveProduct,
    confirmStock,
    copyProduct,
  } = editor;
  const retrySave = useRef(saveProduct);
  retrySave.current = saveProduct;
  useEffect(() => {
    if (save.error && errorKind(save.error) === "retry")
      toast("Не удалось сохранить", { label: "Повторить", run: () => retrySave.current() });
  }, [save.error, toast]);
  const conflict = save.error instanceof HttpError && save.error.code === "VERSION_CONFLICT";
  const promotion = promoZone ? editor.pricePreview(promoZone) : undefined;
  return (
    <CatalogEditorFrame
      frame={frame}
      store={store}
      fallback="/seller/products"
      dirty={dirty && !editing}
      busy={busy}
      onSave={saveProduct}
      canSave={canWrite && !editing}
      header={
        editing && promotion
          ? {
              title: editing.value.id ? "Редактировать фасовку" : "Новая фасовка",
              onBack: () => {
                if (nav.params.get("variant") && variantsUnchanged(editing.value, editor.variants[editing.index]))
                  nav.leave("/seller/products");
                else editor.setEditing(undefined);
              },
            }
          : {
              title: text.name.trim() || (baseline ? "Товар" : "Новый товар"),
              status: baseline ? (
                <StatusPill
                  tone={
                    baseline.status === "selling"
                      ? "success"
                      : baseline.status === "unavailable"
                        ? "warning"
                        : "neutral"
                  }
                >
                  {catalogStatus[baseline.status]}
                </StatusPill>
              ) : undefined,
            }
      }
    >
      {editing ? (
        <ProductVariantEditor
          currency={currency}
          editor={editor}
          canWrite={canWrite}
          editing={editing}
          promotion={promotion}
        />
      ) : (
        <>
          <ProductTextFields
            waitingCount={!text.madeToOrder ? initial?.waitingCount : undefined}
            draft={text}
            update={patchText}
            category={categories.data?.groups.find((row) => row.id === text.categoryId)}
            brand={brands.data?.groups.find((row) => row.id === text.brandId)}
            disabled={disabled}
            onCategory={() => setModal("categories")}
            onBrand={() => setModal("brands")}
            error={error === "Введите название" ? error : undefined}
          />
          <CatalogPhotoSection photos={photos} disabled={disabled} name={text.name} />
          <ProductVariants editor={editor} canWrite={canWrite} currency={currency} promotion={promotion} />
          <ProductStatusFields
            draft={text}
            disabled={disabled}
            changeStatus={pickStatus}
            onRecommendations={() => setModal("recommendations")}
            update={patchText}
          />
          {baseline && (
            <ProductEditorActions
              baseline={baseline}
              draftStatus={text.status}
              canWrite={canWrite}
              busy={busy}
              dirty={dirty}
              storefront={storefront}
              copy={copyProduct}
              remove={() => setModal("delete")}
            />
          )}
        </>
      )}
      {conflict && (
        <CatalogConflict
          busy={busy}
          refresh={async () => {
            const current = await reload?.();
            if (current) {
              setBaseline(current);
              save.reset();
            }
          }}
        />
      )}
      {!partial && !conflict && (error || (save.error && errorKind(save.error) !== "retry")) && (
        <p role="alert" className="text-status-danger-foreground">
          {error || saveMessage}
        </p>
      )}
      {(modal === "categories" || modal === "brands") && (
        <GroupPicker
          store={store}
          kind={modal}
          groups={(modal === "categories" ? categories : brands).data?.groups ?? []}
          onClose={() => setModal(undefined)}
          onSelect={(id) => {
            patchText(modal === "categories" ? { categoryId: id } : { brandId: id });
            setModal(undefined);
          }}
        />
      )}
      {modal === "recommendations" && (
        <ProductRecommendations
          store={store}
          productId={baseline?.id}
          initial={text.recommendationIds}
          onClose={() => setModal(undefined)}
          onConfirm={(ids) => {
            patchText({ recommendationIds: ids });
            setModal(undefined);
          }}
        />
      )}
      {(modal === "pause" || modal === "quantity") && (
        <ProductSalePrompt
          kind={modal}
          onClose={() => setModal(undefined)}
          onPause={(duration) => {
            setPause(duration);
            patchText({ status: "unavailable" });
            setModal(undefined);
          }}
          onRestore={(stock) => {
            setVariants((current) =>
              current.map((row) =>
                row.visible ? { ...row, stock: stock ?? "", unlimited: stock === null, pause: "resume" } : row,
              ),
            );
            setPause(undefined);
            patchText({ status: "selling" });
            setModal(undefined);
          }}
        />
      )}
      {modal === "delete" && baseline && (
        <CatalogProductDelete
          store={store}
          id={baseline.id}
          revision={baseline.revision}
          onCancel={() => setModal(undefined)}
          onDeleted={() => {
            toast("Товар удалён");
            nav.leave("/seller/products", true);
          }}
        />
      )}
      {partial && (
        <ProductStockPrompt
          conflicts={partial.result.conflicts}
          initial={partial.desired}
          onClose={() => nav.leave("/seller/products", true)}
          onConfirm={confirmStock}
          busy={busy}
          error={save.error?.message}
        />
      )}
    </CatalogEditorFrame>
  );
}
