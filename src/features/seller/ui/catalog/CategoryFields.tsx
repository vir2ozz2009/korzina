import { useRef } from "react";
import type { SellerGroup } from "../../../../shared/contracts/seller-catalog";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { CategoryCard } from "../../../../ui/CategoryCard";
import { Input } from "../../../../ui/Input";
import { Sheet } from "../../../../ui/Sheet";
import { StatusPill } from "../../../../ui/StatusPill";
import { PhotoCropEditor } from "../../../media";
import { displayImage } from "./CatalogPhotos";
import type { useGroupDraft } from "./GroupFields";
import { categoryStatus } from "./ShowcaseCategories";

export function CategoryFields({
  draft,
  initial,
  disabled,
  error,
}: {
  draft: ReturnType<typeof useGroupDraft>;
  initial?: SellerGroup;
  disabled: boolean;
  error?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const photos = draft.photos;
  const own = photos.items[0];
  const image = own
    ? { src: own.src ?? "", cropPosition: photos.previewPosition }
    : displayImage(initial?.automaticImage ?? null);
  return (
    <div className="space-y-3">
      {initial && (
        <div>
          <StatusPill tone={!initial.visible ? "neutral" : !initial.hasStorefrontProducts ? "warning" : "success"}>
            {categoryStatus(initial)}
          </StatusPill>
        </div>
      )}
      <section
        className="category-live flex justify-center pb-2 [&>.category-card]:w-[calc((100%_-_2rem)/4.4)]"
        aria-label="Живой вид"
      >
        <CategoryCard name={draft.name} image={image} />
      </section>
      <Card>
        <Input
          label="Название"
          placeholder="Например, Выпечка"
          value={draft.name}
          disabled={disabled}
          maxLength={120}
          onChange={(e) => draft.setName(e.target.value)}
          error={error}
        />
      </Card>
      <Card className="category-photo-field [&>h2]:m-0">
        <h2 className="text-title-3">Фото</h2>
        <p className="text-small text-muted-foreground">{own ? "Своё фото" : "Из первого товара"}</p>
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          disabled={disabled}
          onChange={(e) => {
            photos.replace(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <Button full variant="secondary" disabled={disabled || photos.pending} onClick={() => input.current?.click()}>
          Загрузить фото
        </Button>
        {own && (
          <>
            <Button
              full
              variant="secondary"
              disabled={disabled || photos.pending}
              onClick={() => photos.select(own.id)}
            >
              Изменить кадр
            </Button>
            <Button full variant="ghost" disabled={disabled} onClick={() => photos.remove(own.id)}>
              Убрать своё фото
            </Button>
          </>
        )}
        {photos.error instanceof Error && <p role="alert">{photos.error.message}</p>}
      </Card>
      {photos.active?.src && (
        <Sheet
          open
          title="Изменить кадр"
          form
          onOpenChange={(open) => {
            if (!open) photos.select(undefined);
          }}
        >
          <div className="space-y-3">
            <PhotoCropEditor
              src={photos.selectedOriginal ?? photos.active.src}
              name={draft.name}
              position={photos.position}
              disabled={disabled}
              onChange={photos.crop}
            />
            <Button full onClick={() => photos.select(undefined)}>
              Готово
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
