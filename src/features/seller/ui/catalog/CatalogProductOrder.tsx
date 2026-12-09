import { useBlocker } from "@tanstack/react-router";
import { GripVertical } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import type { SellerProductRow } from "../../../../shared/contracts/seller-catalog";
import { HttpError } from "../../../../shared/http-error";
import { Button } from "../../../../ui/Button";
import { EmptyState } from "../../../../ui/EmptyState";
import { ProductImage } from "../../../../ui/ProductImage";
import { ProductListText } from "../../../../ui/ProductListText";
import { SortableList } from "../../../../ui/SortableList";
import { useCatalogProducts } from "../../catalog-api";
import { useProductOrderCommand } from "../../catalog-order-api";
import type { CatalogFrame } from "./CatalogEditorFrame";
import { productCopy } from "./CatalogProductRow";
import { useCatalogNav } from "./navigation";

export function CatalogProductOrder({
  store,
  currency,
  frame,
  canWrite,
}: {
  store: string;
  currency: string;
  frame: CatalogFrame;
  canWrite: boolean;
}) {
  const nav = useCatalogNav(store);
  const close = () => nav.leave("/seller/products");
  useEffect(() => {
    if (!canWrite) nav.leave("/seller/products");
  }, [canWrite, nav.leave]);
  const query = useCatalogProducts(store, {});
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const [optimistic, setOptimistic] = useState<SellerProductRow[]>();
  const command = useProductOrderCommand(store);
  const total = query.data?.pages[0]?.total ?? 0;
  const loadRef = useRef<HTMLDivElement>(null);
  useBlocker({ enableBeforeUnload: command.locked, shouldBlockFn: () => command.locked });
  useEffect(() => {
    if (!command.locked) setOptimistic(undefined);
  }, [command.locked]);
  async function load() {
    if (!query.hasNextPage || query.isFetchingNextPage || query.isFetchNextPageError) return items;
    const data = await query.fetchNextPage();
    return data.data?.pages.flatMap((page) => page.items) ?? items;
  }
  const loadLatest = useRef(load);
  loadLatest.current = load;
  useEffect(() => {
    const target = loadRef.current;
    if (!target || !query.hasNextPage || query.isFetchNextPageError) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadLatest.current();
      },
      { rootMargin: "180px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [query.hasNextPage, query.isFetchNextPageError]);
  return frame(
    <>
      <p className="order-hint text-meta">
        Перетащите товар за <GripVertical size={16} className="inline" />. В таком порядке товары стоят на витрине.
      </p>
      {command.notice && !command.pending && (
        <div className="inline-notice text-meta" role="status">
          {command.notice}
        </div>
      )}
      <QueryBoundary query={query} template="list">
        {() =>
          items.length ? (
            <SortableList
              items={optimistic ?? items}
              total={total}
              disabled={command.locked}
              onEndReached={load}
              onMove={(id, beforeId, next) => {
                setOptimistic(next);
                void command.send({
                  expectedRevision: query.data?.pages[0].revision ?? -1,
                  action: { kind: "move", id, beforeId },
                });
              }}
              render={(row, index) => (
                <>
                  <span className="position text-caption">{index + 1}</span>
                  <ProductImage {...(row.image ?? {})} alt="" className="order-photo" sizes="48px" />
                  <ProductListText {...productCopy(row, currency)} />
                </>
              )}
            />
          ) : (
            <EmptyState title="Товаров пока нет" />
          )
        }
      </QueryBoundary>
      {command.busy && (
        <p role="status" className="save-state text-meta">
          Сохраняем порядок…
        </p>
      )}
      {command.notice && command.pending && (
        <div className="save-state" role="alert">
          <p className="text-meta">{command.notice}</p>
          <Button variant="secondary" onClick={command.retry}>
            Повторить
          </Button>
        </div>
      )}
      {query.hasNextPage && (
        <div ref={loadRef} className="load-more">
          {query.isFetchNextPageError && <p className="text-meta">Не удалось загрузить товары</p>}
          <Button
            variant="secondary"
            full
            loading={query.isFetchingNextPage}
            onClick={() => {
              if (query.error instanceof HttpError && query.error.code === "VERSION_CONFLICT") void query.refetch();
              else void query.fetchNextPage();
            }}
          >
            {query.isFetchNextPageError ? "Повторить" : "Показать ещё"}
          </Button>
        </div>
      )}
    </>,
    undefined,
    {
      title: "Порядок товаров",
      titleClassName: "text-title-2",
      hideSections: true,
      hideShop: true,
      hideBack: true,
      onBack: () => {
        if (!command.locked) close();
      },
      actions: (
        <Button disabled={command.locked} onClick={close}>
          Готово
        </Button>
      ),
    },
  );
}
