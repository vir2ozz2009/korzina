import { ArrowDown, ArrowUp, GripVertical, Image, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import type { MaterialKind } from "../../../shared/contracts/materials";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { IconButton } from "../../../ui/IconButton";
import { MaterialThumb } from "../../../ui/MaterialThumb";
import { materialRow } from "../../../ui/material-classes";
import { StatusPill } from "../../../ui/StatusPill";
import { HomeRailToggle } from "../../seller";
import { useMaterialCommand } from "../command";
import { materialLabel, productCount, visual } from "../model";
import { useSellerMaterials } from "../seller-api";

export function MaterialList({
  store,
  account,
  kind,
  open,
}: {
  store: string;
  account: string;
  kind: MaterialKind;
  open: (id: string) => void;
}) {
  const query = useSellerMaterials(store, kind);
  const command = useMaterialCommand<{ orderVersion: number }>(store, account);
  const drag = useRef<{ id: string; y: number } | undefined>(undefined);
  const [moves, setMoves] = useState<{ id: string; beforeId: string | null }[]>([]);
  const rows = query.data?.pages.flatMap((p) => p.items) ?? [];
  const ordered = [...rows];
  for (const move of moves) {
    const from = ordered.findIndex((m) => m.id === move.id);
    if (from < 0) continue;
    const item = ordered.splice(from, 1)[0];
    ordered.splice(move.beforeId ? ordered.findIndex((m) => m.id === move.beforeId) : ordered.length, 0, item);
  }
  function shift(id: string, delta: number) {
    const index = ordered.findIndex((m) => m.id === id),
      to = index + delta;
    if (to < 0 || to >= ordered.length) return;
    setMoves([...moves, { id, beforeId: delta < 0 ? ordered[to].id : (ordered[to + 1]?.id ?? null) }]);
  }
  return (
    <div className="seller-list14 -mx-3 -mt-3 space-y-3 p-3">
      {kind === "collections" && <HomeRailToggle store={store} section="collections" />}
      <Button full icon={<Plus size={20} />} disabled={command.locked} onClick={() => open("new")}>
        Создать
      </Button>
      <QueryBoundary query={query} template="list">
        {() =>
          !rows.length ? (
            <Card>
              <h2 className="text-title-3">
                {kind === "banners" ? "Баннер — крупная карточка вверху главной" : "Подборка — товары по теме"}
              </h2>
              <p className="text-meta text-muted-foreground">
                {kind === "banners" ? "Новый чизкейк · 31 декабря работаем до 18:00" : "К завтраку · Для пикника"}
              </p>
            </Card>
          ) : (
            ordered.map((m, i) => (
              <div key={m.id} className={materialRow} data-row={m.id}>
                <IconButton
                  className="order-handle touch-none cursor-grab"
                  disabled={command.locked}
                  aria-label={`Перетащить: ${materialLabel(m)}`}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    drag.current = { id: m.id, y: e.clientY };
                  }}
                  onPointerUp={(e) => {
                    if (drag.current?.id === m.id) {
                      const delta = e.clientY - drag.current.y;
                      if (Math.abs(delta) > 30) shift(m.id, delta > 0 ? 1 : -1);
                      drag.current = undefined;
                    }
                  }}
                  onPointerCancel={() => {
                    drag.current = undefined;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                      e.preventDefault();
                      shift(m.id, e.key === "ArrowUp" ? -1 : 1);
                    }
                  }}
                >
                  <GripVertical size={20} />
                </IconButton>
                <button
                  className="row-open flex min-h-16 min-w-0 flex-1 items-center gap-2.5 text-left"
                  type="button"
                  disabled={command.locked}
                  onClick={() => open(m.id)}
                >
                  {m.photo ? (
                    <MaterialThumb material={visual(m)} />
                  ) : (
                    <span className="photo-thumb grid place-items-center">
                      <Image size={18} />
                    </span>
                  )}
                  <span className="row-text flex min-w-0 flex-col gap-1 [overflow-wrap:anywhere] [&_small]:text-body [&_small]:text-muted-foreground">
                    <span className="text-label">{materialLabel(m)}</span>
                    <small>
                      {kind === "collections"
                        ? productCount(m.productCount)
                        : m.action === "none"
                          ? "Без перехода"
                          : `${m.action === "product" ? "Товар" : "Подборка"} · ${m.targetName}`}
                    </small>
                    <StatusPill
                      tone={m.status === "Показывается" ? "success" : m.status === "Скрыт" ? "neutral" : "warning"}
                    >
                      {m.status}
                    </StatusPill>
                  </span>
                </button>
                <div>
                  <IconButton
                    aria-label={`Выше: ${materialLabel(m)}`}
                    disabled={i === 0 || command.locked}
                    onClick={() => shift(m.id, -1)}
                  >
                    <ArrowUp size={16} />
                  </IconButton>
                  <IconButton
                    aria-label={`Ниже: ${materialLabel(m)}`}
                    disabled={i === rows.length - 1 || command.locked}
                    onClick={() => shift(m.id, 1)}
                  >
                    <ArrowDown size={16} />
                  </IconButton>
                </div>
              </div>
            ))
          )
        }
      </QueryBoundary>
      {moves.length > 0 && (
        <Button
          full
          loading={command.isPending}
          disabled={command.locked}
          onClick={() =>
            command.mutate(
              { path: `/${kind}/order`, input: { moves, expectedVersion: query.data?.pages[0].orderVersion } },
              {
                onSuccess: () => {
                  setMoves([]);
                  void query.refetch();
                },
              },
            )
          }
        >
          Сохранить порядок
        </Button>
      )}
      {command.error && <p role="alert">{command.error.message}</p>}
      {command.attempt && (
        <Button
          full
          loading={command.isPending}
          onClick={() =>
            command.mutate(undefined, {
              onSuccess: () => {
                setMoves([]);
                void query.refetch();
              },
            })
          }
        >
          Проверяем сохранение · Повторить
        </Button>
      )}
      {command.error && !command.attempt && (
        <Button
          variant="secondary"
          onClick={() => {
            setMoves([]);
            void query.refetch();
          }}
        >
          Обновить список
        </Button>
      )}
      {query.hasNextPage && (
        <Button full variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          Показать ещё
        </Button>
      )}
    </div>
  );
}
