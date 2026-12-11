import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, GripVertical, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import type { SellerGroup } from "../../../../shared/contracts/seller-catalog";
import { HttpError } from "../../../../shared/http-error";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { CategoryPlaceholder } from "../../../../ui/CategoryCard";
import { IconButton } from "../../../../ui/IconButton";
import { materialRow, photoThumb } from "../../../../ui/material-classes";
import { ProductImage } from "../../../../ui/ProductImage";
import { StatusPill } from "../../../../ui/StatusPill";
import { useCatalogCommand, useCatalogGroups } from "../../catalog-api";
import type { CatalogFrame } from "./CatalogEditorFrame";
import { HomeRailToggle } from "./HomeRailToggle";
import { useCatalogNav } from "./navigation";

export const categoryStatus = (c: SellerGroup) =>
  !c.visible ? "Скрыта" : !c.hasStorefrontProducts ? "Нет товаров" : "Показывается";
export function ShowcaseCategories({ store, frame }: { store: string; frame: CatalogFrame }) {
  const query = useCatalogGroups(store, "categories");
  const command = useCatalogCommand<{ groups: SellerGroup[]; revision: number }>(store);
  const client = useQueryClient();
  const nav = useCatalogNav(store);
  const [draft, setDraft] = useState<SellerGroup[]>();
  const drag = useRef<{ id: string; y: number } | null>(null);
  const confirmed = query.data?.groups.filter((c) => c.parentId === null) ?? [];
  const rows = draft ?? confirmed;
  function move(id: string, delta: number) {
    if (command.isPending) return;
    const from = rows.findIndex((c) => c.id === id),
      to = from + delta;
    if (from < 0 || to < 0 || to >= rows.length) return;
    const next = [...rows];
    [next[from], next[to]] = [next[to], next[from]];
    setDraft(next);
  }
  return frame(
    <QueryBoundary query={query} template="list">
      {() => (
        <div className="seller-list-cat -mx-3 -mt-3 space-y-3 p-3">
          <HomeRailToggle store={store} section="categories" />
          <Button
            full
            icon={<Plus size={20} />}
            disabled={command.isPending}
            onClick={() => nav.open("/seller/showcase/categories/new")}
          >
            Создать
          </Button>
          {!rows.length ? (
            <Card>
              <h2 className="text-title-3">Категория — раздел товаров</h2>
              <p className="text-meta text-muted-foreground">Молочное · Выпечка</p>
            </Card>
          ) : (
            rows.map((c, i) => (
              <div className={materialRow} key={c.id}>
                <IconButton
                  className="order-handle touch-none cursor-grab"
                  disabled={command.isPending}
                  aria-label={`Перетащить: ${c.name}`}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    drag.current = { id: c.id, y: e.clientY };
                  }}
                  onPointerUp={(e) => {
                    if (drag.current?.id === c.id) {
                      const delta = e.clientY - drag.current.y;
                      if (Math.abs(delta) > 30) move(c.id, delta > 0 ? 1 : -1);
                    }
                    drag.current = null;
                  }}
                  onPointerCancel={() => {
                    drag.current = null;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                      e.preventDefault();
                      move(c.id, e.key === "ArrowUp" ? -1 : 1);
                    }
                  }}
                >
                  <GripVertical size={20} />
                </IconButton>
                <button
                  type="button"
                  className="row-open flex min-h-18 min-w-0 flex-1 items-center gap-2.5 text-left"
                  disabled={command.isPending}
                  onClick={() => nav.open(`/seller/showcase/categories/${encodeURIComponent(c.id)}`)}
                >
                  {c.image ? (
                    <ProductImage className={photoThumb} image={c.image} alt="" />
                  ) : (
                    <span className={`${photoThumb} overflow-hidden`}>
                      <CategoryPlaceholder name={c.name} />
                    </span>
                  )}
                  <span className="row-text flex min-w-0 flex-col gap-1 [overflow-wrap:anywhere]">
                    <span className="text-label">{c.name}</span>
                    <span>
                      <StatusPill tone={!c.visible ? "neutral" : !c.hasStorefrontProducts ? "warning" : "success"}>
                        {categoryStatus(c)}
                      </StatusPill>
                    </span>
                  </span>
                </button>
                <div className="category-order flex flex-none flex-col">
                  <IconButton
                    aria-label={`Выше: ${c.name}`}
                    disabled={i === 0 || command.isPending}
                    onClick={() => move(c.id, -1)}
                  >
                    <ArrowUp size={16} />
                  </IconButton>
                  <IconButton
                    aria-label={`Ниже: ${c.name}`}
                    disabled={i === rows.length - 1 || command.isPending}
                    onClick={() => move(c.id, 1)}
                  >
                    <ArrowDown size={16} />
                  </IconButton>
                </div>
              </div>
            ))
          )}
          {command.error && (
            <Card>
              <p role="alert">
                {command.error instanceof HttpError && command.error.code === "VERSION_CONFLICT"
                  ? "Порядок изменился. Обновите список"
                  : "Не удалось сохранить"}
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  setDraft(undefined);
                  command.reset();
                  void query.refetch();
                }}
              >
                Обновить список
              </Button>
            </Card>
          )}
        </div>
      )}
    </QueryBoundary>,
    draft && (
      <Button
        full
        loading={command.isPending}
        onClick={() =>
          command.mutate(
            {
              path: "/category-order",
              input: { parentId: null, mosaic: false, categories: draft.map(({ id, revision }) => ({ id, revision })) },
            },
            {
              onSuccess: (data) => {
                client.setQueryData(["seller-catalog", store, "categories"], data);
                setDraft(undefined);
              },
              onError: () => setDraft(undefined),
            },
          )
        }
      >
        Сохранить порядок
      </Button>
    ),
  );
}
