import { ArrowDown, ArrowUp, GripVertical, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { useToast } from "../../../../app/shell/ToastProvider";
import type { SellerCategoryOrder, SellerGroup } from "../../../../shared/contracts/seller-catalog";
import { Button } from "../../../../ui/Button";
import { CategoryRail } from "../../../../ui/CategoryRail";
import { CategoryTile } from "../../../../ui/CategoryTile";
import { EmptyState } from "../../../../ui/EmptyState";
import { IconButton } from "../../../../ui/IconButton";
import { ListItem } from "../../../../ui/ListItem";
import { useCatalogCommand, useCatalogGroups } from "../../catalog-api";
import { CatalogEditorFrame, type CatalogFrame } from "./CatalogEditorFrame";
import { GroupThumb } from "./CatalogGroups";
import { displayImage } from "./CatalogPhotos";
import { useCatalogNav } from "./navigation";

export function Showcase({ store, frame, canWrite }: { store: string; frame: CatalogFrame; canWrite: boolean }) {
  const query = useCatalogGroups(store, "categories");
  return (
    <QueryBoundary query={query} template="form">
      {({ groups }) => (
        <Categories
          store={store}
          frame={frame}
          canWrite={canWrite}
          original={groups.filter((row) => row.parentId === null)}
          refresh={query.refetch}
        />
      )}
    </QueryBoundary>
  );
}

const absence = (row: SellerGroup) =>
  !row.onStorefront ? "Скрыта на витрине" : !row.hasStorefrontProducts ? "Нет товаров на витрине" : undefined;

function Categories({
  store,
  frame,
  canWrite,
  original,
  refresh,
}: {
  store: string;
  frame: CatalogFrame;
  canWrite: boolean;
  original: SellerGroup[];
  refresh: () => Promise<unknown>;
}) {
  const nav = useCatalogNav(store);
  const toast = useToast();
  const command = useCatalogCommand(store);
  // A draft exists only while the seller is changing the order.
  const [draft, setDraft] = useState<SellerGroup[]>();
  const [settling, setSettling] = useState(false);
  const dragging = useRef<string | undefined>(undefined);
  const rows = draft ?? original;
  const shown = rows.filter((row) => !absence(row));
  const dirty = !!draft && draft.some((row, index) => row.id !== original[index]?.id);
  const busy = command.isPending || settling;
  function move(from: string, to: string) {
    if (!draft || busy || from === to) return;
    const next = [...draft];
    const fromIndex = next.findIndex((row) => row.id === from);
    const toIndex = next.findIndex((row) => row.id === to);
    if (fromIndex < 0 || toIndex < 0) return;
    next.splice(toIndex, 0, ...next.splice(fromIndex, 1));
    setDraft(next);
  }
  function save() {
    if (!draft) return;
    const input: SellerCategoryOrder = {
      parentId: null,
      mosaic: false,
      categories: draft.map(({ id, revision }) => ({ id, revision })),
    };
    command.mutate(
      { path: "/category-order", input },
      {
        onSuccess: () => {
          setSettling(true);
          void refresh().finally(() => {
            setSettling(false);
            setDraft(undefined);
            toast("Сохранено");
          });
        },
      },
    );
  }
  return (
    <CatalogEditorFrame
      store={store}
      fallback="/seller/more"
      frame={frame}
      dirty={canWrite && dirty}
      busy={busy}
      onSave={save}
      onCancel={() => setDraft(undefined)}
    >
      {!canWrite && <p className="text-meta">Только просмотр</p>}
      <ListItem title="Цвет витрины" onClick={() => nav.open("/seller/shop-color", { store })} />
      <section className="space-y-3" aria-label="Категории на витрине">
        <h2 className="text-title-3">Категории</h2>
        {shown.length > 0 ? (
          <CategoryRail>
            {shown.map((row) => (
              <CategoryTile key={row.id} name={row.name} image={displayImage(row.image) ?? undefined} />
            ))}
          </CategoryRail>
        ) : (
          rows.length > 0 && <p className="text-meta text-muted-foreground">Покупатели пока не видят категорий</p>
        )}
        {!rows.length ? (
          <EmptyState title="Категорий пока нет" />
        ) : draft ? (
          <ul className="space-y-2" aria-label="Порядок категорий">
            {draft.map((row, index) => (
              <li
                key={row.id}
                data-order-id={row.id}
                className="flex items-center gap-1 rounded-xl bg-card py-1 pr-1 pl-3"
                onDragOver={(event) => {
                  if (dragging.current) event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragging.current) move(dragging.current, row.id);
                }}
              >
                <span className="min-w-0 flex-1 text-label wrap-anywhere">{row.name}</span>
                <IconButton
                  aria-label={`${row.name}: выше`}
                  disabled={busy || index === 0}
                  onClick={() => move(row.id, draft[index - 1].id)}
                >
                  <ArrowUp size={16} />
                </IconButton>
                <IconButton
                  aria-label={`${row.name}: ниже`}
                  disabled={busy || index + 1 === draft.length}
                  onClick={() => move(row.id, draft[index + 1].id)}
                >
                  <ArrowDown size={16} />
                </IconButton>
                <button
                  type="button"
                  aria-label={`Перетащить: ${row.name}`}
                  draggable
                  disabled={busy}
                  className="grid min-h-11 min-w-11 touch-none cursor-grab place-items-center"
                  onDragStart={(event) => {
                    dragging.current = row.id;
                    event.dataTransfer.setData("text/plain", row.id);
                  }}
                  onDragEnd={() => {
                    dragging.current = undefined;
                  }}
                  onPointerDown={(event) => {
                    if (event.pointerType !== "mouse") event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onPointerUp={(event) => {
                    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                    const target = document
                      .elementFromPoint(event.clientX, event.clientY)
                      ?.closest<HTMLElement>("[data-order-id]");
                    if (target?.dataset.orderId) move(row.id, target.dataset.orderId);
                  }}
                >
                  <GripVertical size={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="space-y-2" aria-label="Список категорий">
            {rows.map((row) => (
              <li key={row.id}>
                <ListItem
                  title={row.name}
                  subtitle={absence(row)}
                  icon={<GroupThumb name={row.name} image={displayImage(row.image) ?? undefined} />}
                  onClick={() => nav.open(`/seller/categories/${encodeURIComponent(row.id)}`)}
                />
              </li>
            ))}
          </ul>
        )}
        {canWrite && rows.length > 1 && !dirty && (
          <Button full variant="secondary" disabled={busy} onClick={() => setDraft(draft ? undefined : original)}>
            {draft ? "Готово" : "Изменить порядок"}
          </Button>
        )}
        {canWrite && !draft && (
          <Button full variant="secondary" icon={<Plus size={18} />} onClick={() => nav.open("/seller/categories/new")}>
            Добавить категорию
          </Button>
        )}
      </section>
      {canWrite && !draft && (
        <div className="showcase14 space-y-3">
          <ListItem
            title="Подборки"
            subtitle="Товары по теме"
            onClick={() => nav.open("/seller/collections", { store })}
          />
          <ListItem
            title="Баннеры"
            subtitle="Крупные карточки на главной"
            onClick={() => nav.open("/seller/banners", { store })}
          />
        </div>
      )}
      {command.error && <p role="alert">{command.error.message}</p>}
    </CatalogEditorFrame>
  );
}
