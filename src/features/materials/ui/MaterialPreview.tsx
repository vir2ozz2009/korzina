import { useEffect, useRef, useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import type { Material } from "../../../shared/contracts/materials";
import { materialDraft } from "../../../shared/contracts/materials";
import { HttpError } from "../../../shared/http-error";
import { BannerCard } from "../../../ui/BannerCard";
import { Button } from "../../../ui/Button";
import { CollectionCard } from "../../../ui/CollectionCard";
import { bannerRail, collectionRail } from "../../../ui/material-classes";
import { SectionHeader } from "../../../ui/SectionHeader";
import { StoreHeader } from "../../../ui/StoreHeader";
import { HomeView } from "../../catalog";
import { visual } from "../model";
import { loadMaterial, type Preview, previewMaterial } from "../seller-api";
import { PreviewCollection, PreviewProduct, previewTiles } from "./PreviewCatalog";
export function MaterialPreview({
  data,
  store,
  onClose,
  onDenied,
}: {
  data: Preview;
  store: string;
  onClose: () => void;
  onDenied: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    trigger = useRef(document.activeElement as HTMLElement | null);
  const [page, setPage] = useState<"home" | "collection" | "product">("home");
  const [product, setProduct] = useState(""),
    [collection, setCollection] = useState(
      data.material.kind === "collections"
        ? data.material
        : data.target && "title" in data.target
          ? data.target
          : undefined,
    );
  const [origin, setOrigin] = useState<"home" | "collection">("home"),
    [error, setError] = useState("");
  useEffect(() => {
    ref.current?.showModal();
    return () => {
      ref.current?.close();
      trigger.current?.focus();
    };
  }, []);
  const m = data.material;
  function openProduct(id: string) {
    setProduct(id);
    setOrigin(page === "collection" ? "collection" : "home");
    setPage("product");
  }
  async function open(material: Material) {
    if (material.action === "none" && material.kind === "banners") return;
    if (material.action === "product" && material.targetId) {
      openProduct(material.targetId);
      return;
    }
    if (material.kind === "collections") {
      try {
        setCollection(material.id === m.id ? material : await loadMaterial(store, material.id));
        setPage("collection");
      } catch (error) {
        if (error instanceof HttpError && [401, 403].includes(error.status)) onDenied();
        else setError(error instanceof Error ? error.message : "Не удалось загрузить");
      }
      return;
    }
    try {
      const next = await previewMaterial(
        store,
        material.kind,
        materialDraft.parse(material),
        material.id === "preview" ? undefined : material.id,
      );
      if (next.target && "title" in next.target) {
        setCollection(next.target);
        setPage("collection");
      } else setError("Подборка недоступна");
    } catch (e) {
      if (e instanceof HttpError && [401, 403].includes(e.status)) onDenied();
      else setError(e instanceof Error ? e.message : "Не удалось загрузить");
    }
  }
  return (
    <dialog
      ref={ref}
      onClickCapture={(event) => {
        if (event.target instanceof Element && event.target.closest("a")) event.preventDefault();
      }}
      aria-label="Предпросмотр"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-dvh w-full max-w-full bg-background text-foreground backdrop:bg-background"
    >
      <div className="mx-auto max-w-(--content-max)">
        <div className="preview-top sticky top-0 z-25 space-y-2 border-b border-border bg-card px-3 py-2 [&>div]:flex [&>div]:items-center [&>div]:justify-between [&>div]:gap-2">
          <div>
            <span className="text-label">Предпросмотр</span>
            <Button variant="ghost" onClick={onClose}>
              Закрыть
            </Button>
          </div>
          {m.kind === "collections" && (
            <div>
              <Button variant={page === "home" ? "soft" : "ghost"} onClick={() => setPage("home")}>
                На главной
              </Button>
              <Button
                variant={page === "collection" ? "soft" : "ghost"}
                onClick={() => {
                  setCollection(m);
                  setPage("collection");
                }}
              >
                Подборка
              </Button>
            </div>
          )}
        </div>
        {m.status !== "Показывается" && (
          <p className="preview-note bg-status-warning px-3 py-2 text-small text-status-warning-foreground">
            {m.status === "Скрыт" ? "Не опубликовано" : m.status}
          </p>
        )}
        {error && (
          <p role="alert" className="px-3 text-small text-status-danger-foreground">
            {error}
          </p>
        )}
        {page === "home" ? (
          <>
            <StoreHeader name={bootstrap?.name ?? "Магазин"} logo={bootstrap?.profile?.logo?.src} />
            <div className="p-3">
              <HomeView
                categories={data.catalog.categories
                  .filter((c) => !c.parentId && c.hasProducts)
                  .map((c) => ({ ...c, image: c.image ?? undefined }))}
                products={previewTiles(data.catalog, openProduct)}
                brands={data.catalog.brands.filter((b) => b.hasProducts)}
                banners={
                  <div className={bannerRail} data-single={data.home.banners.length === 1}>
                    {data.home.banners.map((b) => (
                      <BannerCard key={b.id} material={visual(b)} onOpen={() => void open(b)} />
                    ))}
                  </div>
                }
                collections={
                  data.home.collections.length > 0 && (
                    <section className="space-y-2">
                      <SectionHeader title="Подборки" />
                      <div className={collectionRail}>
                        {data.home.collections.map((c) => (
                          <CollectionCard key={c.id} material={visual(c)} onOpen={() => void open(c)} />
                        ))}
                      </div>
                    </section>
                  )
                }
              />
            </div>
          </>
        ) : page === "product" ? (
          <PreviewProduct onDenied={onDenied} store={store} id={product} onBack={() => setPage(origin)} />
        ) : (
          collection && (
            <PreviewCollection
              onDenied={onDenied}
              key={collection.id}
              store={store}
              draft={materialDraft.parse(collection)}
              open={openProduct}
              onBack={() => setPage("home")}
            />
          )
        )}
      </div>
    </dialog>
  );
}
