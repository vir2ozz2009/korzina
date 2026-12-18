import { ImagePlus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "../../../../ui/Button";
import { ProductImage } from "../../../../ui/ProductImage";
import { Sheet } from "../../../../ui/Sheet";
import { Section } from "../SellerSections";
import { CatalogPhotos, type useCatalogPhotos } from "./CatalogPhotos";
export function CatalogPhotoSection({
  photos,
  disabled,
  name,
  kind = "product",
  open: externalOpen,
  onOpenChange,
  editor,
}: {
  photos: ReturnType<typeof useCatalogPhotos>;
  disabled: boolean;
  name: string;
  kind?: "product" | "category" | "brand";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  editor?: ReactNode;
}) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = externalOpen ?? localOpen;
  const setOpen = onOpenChange ?? setLocalOpen;
  const label =
    kind === "brand" ? "Логотип бренда" : kind === "category" ? "Фото категории" : `${photos.items.length} фото`;
  const hint = photos.items.length
    ? "Своё фото"
    : kind === "brand"
      ? "Инициалы вместо логотипа"
      : kind === "category"
        ? "Фото первого товара"
        : "Фото пока нет";
  return (
    <Section title="Фото">
      <div className="flex gap-3 items-center">
        <button type="button" className="smm-photo" onClick={() => setOpen(true)} aria-label="Открыть фото">
          {photos.items[0]?.src ? (
            <ProductImage
              image={{ src: photos.items[0].src, cropPosition: photos.previewPosition }}
              alt={name}
              className="size-9.5"
            />
          ) : kind === "brand" ? (
            <span className="text-title-2">{name.slice(0, 2)}</span>
          ) : (
            <ImagePlus size={28} />
          )}
          <span className="text-small">
            {photos.items.length ? (kind === "product" ? "Обложка" : name) : "Добавить фото"}
          </span>
        </button>
        <div className="min-w-0">
          <p className="text-label">{label}</p>
          <p className="text-small text-muted-foreground">{hint}</p>
        </div>
      </div>
      <Button full variant="secondary" disabled={disabled && !photos.items.length} onClick={() => setOpen(true)}>
        {photos.items.length ? "Изменить фото" : "Добавить фото"}
      </Button>
      <Sheet open={open} title={kind === "brand" ? "Логотип бренда" : "Фото"} onOpenChange={setOpen} form>
        <div className="smm-photos space-y-3">
          {editor ?? <CatalogPhotos photos={photos} disabled={disabled} single={kind !== "product"} label={label} />}
          <Button full variant="secondary" onClick={() => setOpen(false)}>
            Готово
          </Button>
        </div>
      </Sheet>
    </Section>
  );
}
