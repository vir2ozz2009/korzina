import { useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import type { Material } from "../../../shared/contracts/materials";
import { Button } from "../../../ui/Button";
import { Checkbox } from "../../../ui/Checkbox";
import { Input } from "../../../ui/Input";
import { ListItem } from "../../../ui/ListItem";
import { photoThumb } from "../../../ui/material-classes";
import { ProductImage } from "../../../ui/ProductImage";
import { Sheet } from "../../../ui/Sheet";
import { resolveDocumentImage } from "../../catalog";
import { useCatalogProducts } from "../../seller";
import { type MaterialProduct, useSellerMaterials } from "../seller-api";

export function ProductPicker({
  store,
  selected,
  onDone,
  onCancel,
  single = false,
}: {
  store: string;
  selected: string[];
  onDone: (ids: string[], product?: MaterialProduct) => void;
  onCancel: () => void;
  single?: boolean;
}) {
  const [q, setQ] = useState(""),
    [ids, setIds] = useState(selected);
  const query = useCatalogProducts(store, { q, filter: "all" });
  return (
    <Sheet
      open
      title={single ? "Выберите товар" : "Добавить товары"}
      form
      onOpenChange={(v) => {
        if (!v) onCancel();
      }}
    >
      <Input label="Поиск по каталогу" value={q} onChange={(e) => setQ(e.target.value)} />
      <QueryBoundary query={query} template="list">
        {() =>
          query.data?.pages
            .flatMap((p) => p.items)
            .map((p) => (
              <div key={p.id} className="flex items-center gap-2">
                {p.image && (
                  <ProductImage
                    className={photoThumb}
                    image={resolveDocumentImage(p.image, bootstrap?.mediaOrigin ?? "")}
                    alt=""
                  />
                )}
                {single ? (
                  <ListItem
                    title={p.name}
                    subtitle={p.status === "selling" ? undefined : "Нет в наличии"}
                    onClick={() => onDone([p.id])}
                  />
                ) : (
                  <Checkbox
                    label={p.name}
                    description={p.status === "selling" ? undefined : "Нет в наличии"}
                    checked={ids.includes(p.id)}
                    onChange={(e) => setIds(e.target.checked ? [...ids, p.id] : ids.filter((id) => id !== p.id))}
                  />
                )}
              </div>
            ))
        }
      </QueryBoundary>
      {query.hasNextPage && (
        <Button full variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          Показать ещё
        </Button>
      )}
      {!single && (
        <Button full onClick={() => onDone(ids)}>
          Готово · {ids.length}
        </Button>
      )}
      <Button full variant="ghost" onClick={onCancel}>
        Отмена
      </Button>
    </Sheet>
  );
}
export function CollectionPicker({
  store,
  onDone,
  onNew,
  onCancel,
}: {
  store: string;
  onDone: (m: Material) => void;
  onNew: () => void;
  onCancel: () => void;
}) {
  const query = useSellerMaterials(store, "collections");
  return (
    <Sheet
      open
      title="Выберите подборку"
      onOpenChange={(v) => {
        if (!v) onCancel();
      }}
    >
      <button
        type="button"
        className="nested-collection-create flex min-h-14 w-full items-center gap-3 py-1.5 text-left text-body text-primary-strong"
        onClick={onNew}
      >
        <span className="flex-1">+ Новая подборка</span>
      </button>
      <QueryBoundary query={query} template="list">
        {() =>
          query.data?.pages
            .flatMap((p) => p.items)
            .map((m) => (
              <ListItem
                key={m.id}
                title={m.title}
                subtitle={m.status === "Показывается" ? undefined : m.status}
                onClick={() => onDone(m)}
              />
            ))
        }
      </QueryBoundary>
      {query.hasNextPage && (
        <Button full variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          Показать ещё
        </Button>
      )}
    </Sheet>
  );
}
