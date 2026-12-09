import { useBlocker } from "@tanstack/react-router";
import { useDeferredValue, useEffect, useState } from "react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { useToast } from "../../../../app/shell/ToastProvider";
import type { SellerBulkInput, SellerProductRow } from "../../../../shared/contracts/seller-catalog";
import { HttpError } from "../../../../shared/http-error";
import { Button } from "../../../../ui/Button";
import { EmptyState } from "../../../../ui/EmptyState";
import { type BulkResult, useCatalogCommand, useCatalogProducts } from "../../catalog-api";
import { useProductOrderCommand } from "../../catalog-order-api";
import { CatalogActions } from "./CatalogActions";
import type { CatalogFrame } from "./CatalogEditorFrame";
import { CatalogProductActions } from "./CatalogProductActions";
import { CatalogProductRow } from "./CatalogProductRow";
import { CatalogProductsFooter, CatalogProductsToolbar, filters, productListHeader } from "./CatalogProductsChrome";
import { useCatalogNav } from "./navigation";

export function CatalogProducts({
  store,
  currency,
  canWrite,
  canReadSales,
  frame,
}: {
  store: string;
  currency: string;
  canWrite: boolean;
  canReadSales: boolean;
  frame: CatalogFrame;
}) {
  const nav = useCatalogNav(store);
  const [picked, setPicked] = useState<SellerProductRow[]>([]);
  const [selecting, setSelecting] = useState(false);
  useEffect(() => {
    if (!canWrite) {
      setSelecting(false);
      setPicked([]);
      setAction(undefined);
    }
  }, [canWrite]);
  const [action, setAction] = useState<{ rows: SellerProductRow[]; intent?: "pause" | "resume" }>();
  const command = useCatalogCommand<BulkResult>(store);
  const toast = useToast();
  const first = useProductOrderCommand(
    store,
    (ids) => {
      setPicked((selection) => selection.filter((row) => !ids.includes(row.id)));
      setAction(undefined);
      toast(`Применилось к товарам: ${ids.length}`);
    },
    (ids) => {
      setPicked((selection) => selection.filter((row) => ids.includes(row.id)));
      setAction(undefined);
    },
  );
  useBlocker({ enableBeforeUnload: first.locked, shouldBlockFn: () => first.locked });
  const search = nav.params.get("q") ?? "";
  const filter = filters.find((row) => row.value === nav.params.get("filter"))?.value ?? "all";
  const category = nav.params.get("category") ?? undefined;
  const brand = nav.params.get("brand") ?? undefined;
  const query = useCatalogProducts(store, { filter, q: useDeferredValue(search), category, brand });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  function change(q: string, filter: string) {
    if (q === search && filter === (nav.params.get("filter") ?? "all")) return;
    setPicked([]);
    nav.open("/seller/products", { q, filter, category, brand }, true);
  }
  const openProduct = (id: string) => nav.open(`/seller/products/${encodeURIComponent(id)}`, { category, brand });
  function changeVisibility(row: SellerProductRow) {
    const input: SellerBulkInput = { products: [{ id: row.id, revision: row.revision }], action: { kind: "show" } };
    command.mutate(
      { path: "/bulk", input },
      {
        onSuccess: ({ failed }) =>
          toast(failed.length ? "Включите хотя бы одну фасовку или обновите товар" : "Товар показан"),
        onError: (error) => toast(error.message),
      },
    );
  }
  function switchSale(row: SellerProductRow) {
    if (row.status === "selling") setAction({ rows: [row], intent: "pause" });
    else
      command.mutate(
        {
          path: "/bulk",
          input: { products: [{ id: row.id, revision: row.revision }], action: { kind: "resume" } },
        },
        {
          onSuccess: ({ failed }) => {
            if (failed[0]?.code === "STOCK_REQUIRED") setAction({ rows: [row], intent: "resume" });
            else toast(failed.length ? "Данные изменились" : "Товар снова в продаже");
          },
          onError: (error) => toast(error.message),
        },
      );
  }
  function clearSelection() {
    if (first.locked) return;
    first.clear();
    setPicked([]);
    setSelecting(false);
  }
  function choose(row: SellerProductRow) {
    if (picked.some((item) => item.id === row.id)) setPicked(picked.filter((item) => item.id !== row.id));
    else if (picked.length >= 32) toast("Можно выбрать до 32 товаров");
    else setPicked([...picked, row]);
  }
  return frame(
    <>
      {first.notice && !action && (
        <div role="status" className="inline-notice text-meta">
          {first.notice}
        </div>
      )}
      <CatalogProductsToolbar
        search={search}
        filter={filter}
        change={change}
        reviews={canWrite && !selecting ? () => nav.open("/seller/reviews") : undefined}
      />
      <QueryBoundary query={query} template="list">
        {() =>
          items.length ? (
            <>
              <div className="product-card sell-products-list">
                {items.map((row) => (
                  <CatalogProductRow
                    key={row.id}
                    row={row}
                    currency={currency}
                    canWrite={canWrite}
                    selecting={selecting}
                    selected={picked.some((item) => item.id === row.id)}
                    onSelect={() => choose(row)}
                    onOpen={() => openProduct(row.id)}
                    onReviews={() => nav.open("/seller/reviews", { product: row.id, productName: row.name })}
                    actions={
                      <CatalogProductActions
                        row={row}
                        disabled={command.isPending}
                        canWrite={canWrite}
                        sale={() => switchSale(row)}
                        show={() => changeVisibility(row)}
                        statistics={
                          canReadSales
                            ? () =>
                                nav.open(`/seller/statistics/products/${encodeURIComponent(row.id)}`, {
                                  back: nav.location.href,
                                })
                            : undefined
                        }
                      />
                    }
                  />
                ))}
              </div>
              {query.isFetchNextPageError && <p role="alert">{query.error?.message}</p>}
              {query.hasNextPage && (
                <Button
                  variant="secondary"
                  full
                  loading={query.isFetchingNextPage}
                  onClick={() => {
                    if (query.error instanceof HttpError && query.error.code === "VERSION_CONFLICT")
                      void query.refetch();
                    else void query.fetchNextPage();
                  }}
                >
                  {query.isFetchNextPageError ? "Повторить" : "Показать ещё"}
                </Button>
              )}
            </>
          ) : (
            <EmptyState
              title={search || filter !== "all" ? "Ничего не найдено" : "Товаров пока нет"}
              action={search || filter !== "all" ? "Все товары" : undefined}
              onAction={() => change("", "all")}
            />
          )
        }
      </QueryBoundary>
      {action && (
        <CatalogActions
          store={store}
          rows={action.rows}
          intent={action.intent}
          first={
            action.intent
              ? undefined
              : {
                  busy: first.locked,
                  notice: first.notice,
                  apply: () => {
                    if (first.pending) first.retry();
                    else if (query.data)
                      void first.send({
                        expectedRevision: query.data.pages[0].revision,
                        action: { kind: "first", ids: action.rows.map((row) => row.id) },
                      });
                  },
                }
          }
          onClose={() => {
            first.clear();
            setAction(undefined);
          }}
          onApplied={(applied) => setPicked((selection) => selection.filter((row) => !applied.includes(row.id)))}
        />
      )}
    </>,
    canWrite ? (
      <CatalogProductsFooter
        selecting={selecting}
        count={picked.length}
        clearSelection={clearSelection}
        actions={() => setAction({ rows: picked })}
        add={() => openProduct("new")}
      />
    ) : undefined,
    productListHeader({
      selecting,
      count: picked.length,
      clearSelection,
      canWrite,
      title: category ? "Товары категории" : brand ? "Товары бренда" : "Товары",
      select: () => setSelecting(true),
      order: () => nav.open("/seller/product-order", { q: search, filter, category, brand, back: nav.location.href }),
    }),
  );
}
