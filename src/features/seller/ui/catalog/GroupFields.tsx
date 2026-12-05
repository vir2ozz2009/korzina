import { useState } from "react";
import type { SellerGroup, SellerGroupInput, SellerGroupKind } from "../../../../shared/contracts/seller-catalog";
import { Card } from "../../../../ui/Card";
import { CategoryTile } from "../../../../ui/CategoryTile";
import { Input } from "../../../../ui/Input";
import { Switch } from "../../../../ui/Switch";
import { CatalogPhotos, displayImage, useCatalogPhotos } from "./CatalogPhotos";

export function useGroupDraft(store: string, group: SellerGroup | undefined, parentId: string | null) {
  const [name, setName] = useState(group?.name ?? "");
  const [visible, setVisible] = useState(group?.visible ?? true);
  const photos = useCatalogPhotos(store, group?.photo ? [group.photo] : [], 1);
  const data: SellerGroupInput = {
    name: name.trim(),
    visible,
    parentId,
    photo: photos.values[0] ?? null,
    expectedRevision: group?.revision,
  };
  const dirty = name !== (group?.name ?? "") || visible !== (group?.visible ?? true) || photos.dirty;
  // Without an own photo the storefront shows the automatic one.
  const automatic = group?.photo ? null : (group?.image ?? null);
  return { name, setName, visible, setVisible, photos, data, dirty, automatic };
}
export function GroupFields({
  draft,
  kind,
  disabled,
  error,
}: {
  draft: ReturnType<typeof useGroupDraft>;
  kind: SellerGroupKind;
  disabled: boolean;
  error?: string;
}) {
  const category = kind === "categories";
  return (
    <>
      <Card className="space-y-3">
        <Input
          label="Название"
          value={draft.name}
          disabled={disabled}
          maxLength={120}
          error={error}
          onChange={(event) => draft.setName(event.target.value)}
        />
        <Switch
          label="Показывать на витрине"
          checked={draft.visible}
          disabled={disabled}
          onChange={(event) => draft.setVisible(event.target.checked)}
        />
      </Card>
      <Card className="space-y-3">
        <CatalogPhotos
          photos={draft.photos}
          disabled={disabled}
          single
          label={category ? "Фото категории" : "Логотип бренда"}
        />
        {category ? (
          <div className="flex items-center gap-3">
            <div className="w-24 shrink-0">
              <CategoryTile
                name={draft.name.trim() || "Название"}
                image={
                  draft.photos.items[0]?.src
                    ? { src: draft.photos.items[0].src, cropPosition: draft.photos.values[0]?.cropPosition }
                    : (displayImage(draft.automatic) ?? undefined)
                }
              />
            </div>
            <p className="text-meta text-muted-foreground">
              {draft.photos.items.length ? "Так увидят покупатели" : "Фото первого товара"}
            </p>
          </div>
        ) : (
          !draft.photos.items.length && <p className="text-meta text-muted-foreground">Инициалы вместо логотипа</p>
        )}
      </Card>
    </>
  );
}
