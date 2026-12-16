import { useEffect, useState } from "react";
import { errorKind } from "../../../shared/http-error";
import { ImageViewer } from "../../../ui/ImageViewer";
import { ProductImage } from "../../../ui/ProductImage";
import { useDraftPhoto } from "../api";
export function DraftPhoto({ id, onExpired }: { id: string; onExpired: () => void }) {
  const photo = useDraftPhoto(id),
    [source, setSource] = useState<string>();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!photo.data) return;
    const url = URL.createObjectURL(photo.data);
    setSource(url);
    return () => URL.revokeObjectURL(url);
  }, [photo.data]);
  useEffect(() => {
    if (photo.error && errorKind(photo.error) !== "retry") onExpired();
  }, [photo.error, onExpired]);
  return source ? (
    <>
      <button type="button" aria-label="Открыть фото к заявке" onClick={() => setOpen(true)}>
        <ProductImage image={source} alt="Фото к заявке" className="thumb" />
      </button>
      {open && (
        <ImageViewer
          images={[source]}
          index={0}
          name="Фото к заявке"
          onIndexChange={() => {}}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  ) : (
    <span role="status">{photo.error ? "Добавьте фото ещё раз" : "Загружаем фото…"}</span>
  );
}
