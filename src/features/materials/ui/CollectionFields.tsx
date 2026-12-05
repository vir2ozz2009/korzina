import { ArrowDown, ArrowUp, Image, Plus, X } from "lucide-react";
import { bootstrap } from "../../../app/bootstrap";
import type { MaterialDraft } from "../../../shared/contracts/materials";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { IconButton } from "../../../ui/IconButton";
import { Input } from "../../../ui/Input";
import { photoThumb } from "../../../ui/material-classes";
import { resolveDocumentImage } from "../../catalog";
import { count } from "../model";
import type { MaterialProduct } from "../seller-api";
export function CollectionFields({
  draft,
  patch,
  products,
  onAdd,
  onPhoto,
  onCrop,
  hasPhoto,
  error,
  titleError,
}: {
  draft: MaterialDraft;
  patch: (p: Partial<MaterialDraft>) => void;
  products: MaterialProduct[];
  onAdd: () => void;
  onPhoto: () => void;
  onCrop: () => void;
  hasPhoto: boolean;
  error?: string;
  titleError?: string;
}) {
  function move(id: string, delta: number) {
    const ids = [...draft.products],
      i = ids.indexOf(id);
    [ids[i], ids[i + delta]] = [ids[i + delta], ids[i]];
    patch({ products: ids });
  }
  return (
    <>
      <Card>
        <Input
          name="title"
          label="Название"
          value={draft.title}
          onChange={(e) => patch({ title: e.target.value })}
          hint={`${count(draft.title)} / 30`}
          error={titleError ?? (count(draft.title) > 30 ? "Не больше 30 символов" : undefined)}
        />
      </Card>
      <Card>
        <h2 className="text-title-3">Товары · {draft.products.length}</h2>
        {draft.products.map((id, i) => {
          const p = products.find((p) => p.id === id);
          return (
            <div key={id} className="flex items-center gap-2">
              {p?.photo && (
                <img
                  className={photoThumb}
                  src={resolveDocumentImage(p.photo, bootstrap?.mediaOrigin ?? "")?.src}
                  alt=""
                />
              )}
              <span className="min-w-0 flex-1 text-label">
                {p?.name ?? "Товар удалён"}
                {p && !p.available && <span className="block text-small text-muted-foreground">Нет в наличии</span>}
              </span>
              <IconButton aria-label={`Выше: ${p?.name ?? ""}`} disabled={i === 0} onClick={() => move(id, -1)}>
                <ArrowUp size={18} />
              </IconButton>
              <IconButton
                aria-label={`Ниже: ${p?.name ?? ""}`}
                disabled={i === draft.products.length - 1}
                onClick={() => move(id, 1)}
              >
                <ArrowDown size={18} />
              </IconButton>
              <IconButton
                aria-label={`Убрать: ${p?.name ?? ""}`}
                onClick={() => patch({ products: draft.products.filter((x) => x !== id) })}
              >
                <X size={18} />
              </IconButton>
            </div>
          );
        })}
        <Button full variant="secondary" icon={<Plus size={18} />} name="products" onClick={onAdd}>
          Добавить товары
        </Button>
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
      </Card>
      <Card>
        <h2 className="text-title-3">Фото</h2>
        {!draft.photoId && <p className="text-meta text-muted-foreground">Из первого товара</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={<Image size={18} />} name="photoId" onClick={onPhoto}>
            Загрузить фото
          </Button>
          {hasPhoto && (
            <Button variant="ghost" onClick={onCrop}>
              Изменить кадр
            </Button>
          )}
        </div>
        {draft.photoId && (
          <Button variant="ghost" onClick={() => patch({ photoId: null })}>
            Убрать своё фото
          </Button>
        )}
      </Card>
    </>
  );
}
