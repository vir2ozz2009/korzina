import { useQuery } from "@tanstack/react-query";
import { Camera, X } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { IconButton } from "../../../ui/IconButton";
import { PhotoPicker } from "../../../ui/PhotoPicker";
import { imageSource } from "../../../ui/product-image";
import { SheetContent } from "../../../ui/SheetContent";
import { useMediaUploads } from "../../media";
import { sellerSessionHeaders } from "../../seller";
import { broadcastRequest } from "../api";
export function BroadcastPhoto({
  store,
  photoId,
  disabled,
  setPhoto,
  uploading,
}: {
  store: string;
  photoId: string | null;
  disabled: boolean;
  setPhoto: (id: string | null) => void;
  uploading: (value: boolean) => void;
}) {
  const photos = useMediaUploads(true, "broadcast", { store, headers: sellerSessionHeaders() });
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const item = photos.items[0];
  const id = item?.result?.id;
  const saved = useQuery({
    queryKey: ["broadcast-photo", store, photoId],
    enabled: !!photoId && !id,
    retry: false,
    queryFn: ({ signal }) =>
      broadcastRequest<{ photo: string }>(store, `/photos/${photoId}`, undefined, undefined, signal),
  });
  const selected = useEffectEvent((id: string) => {
    setPhoto(id);
    setOpen(false);
  });
  const reportUploading = useEffectEvent(uploading);
  useEffect(() => {
    if (id) selected(id);
  }, [id]);
  const pending = !!item && item.status !== "ready";
  useEffect(() => reportUploading(pending), [pending]);
  const photo = imageSource(item?.result?.image).src ?? saved.data?.photo;
  return (
    <div>
      <p className="text-label">
        Фото <span className="text-small text-muted-foreground">по желанию</span>
      </p>
      {photoId && photo ? (
        <div className="b144-photo relative mt-2 size-24">
          <button
            type="button"
            ref={trigger}
            aria-label="Заменить фото"
            disabled={disabled}
            onClick={() => setOpen(true)}
            className="size-24 overflow-hidden rounded-md bg-input"
          >
            <img src={photo} alt="Фото сообщения" className="size-full object-contain" />
          </button>
          <IconButton
            aria-label="Убрать фото"
            disabled={disabled}
            className="absolute! -top-1.5 -right-1.5 bg-card"
            onClick={() => {
              setPhoto(null);
              if (item) photos.remove(item.id);
            }}
          >
            <X size={18} />
          </IconButton>
        </div>
      ) : (
        <button
          type="button"
          ref={trigger}
          className="b144-add-photo mt-2 flex size-24 flex-col items-center justify-center gap-1 rounded-md bg-input text-muted-foreground"
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          <Camera size={24} />
          <span className="w-full text-caption">Добавить фото</span>
        </button>
      )}
      <SheetContent open={open} onOpenChange={setOpen} title="Фото сообщения" returnFocus={trigger} form>
        <PhotoPicker
          label="Фото сообщения"
          items={[]}
          onAdd={(files) => {
            for (const item of photos.items) photos.remove(item.id);
            photos.add(files.slice(0, 1));
          }}
          onRemove={photos.remove}
          onRetry={photos.retry}
          multiple={false}
          disabled={disabled || pending}
        />
        {item && (
          <PhotoPicker
            label="Загрузка фото"
            items={photos.items}
            onAdd={photos.add}
            onRemove={photos.remove}
            onRetry={photos.retry}
            multiple={false}
            disabled={disabled}
          />
        )}
      </SheetContent>
    </div>
  );
}
