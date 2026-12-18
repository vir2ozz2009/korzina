import { useRef } from "react";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Sheet } from "../../../../ui/Sheet";
import { PhotoCropEditor } from "../../../media";
import type { useGroupDraft } from "./GroupFields";
export function CategoryPhotoEditor({
  draft,
  disabled,
}: {
  draft: ReturnType<typeof useGroupDraft>;
  disabled: boolean;
}) {
  const input = useRef<HTMLInputElement>(null),
    photos = draft.photos,
    own = photos.items[0];
  return (
    <>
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
    </>
  );
}
