import { Plus } from "lucide-react";
import { type ReactNode, useDeferredValue, useEffect, useState } from "react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { useToast } from "../../../../app/shell/ToastProvider";
import type { SellerBulkInput, SellerProductRow } from "../../../../shared/contracts/seller-catalog";
import { HttpError } from "../../../../shared/http-error";
import { Button } from "../../../../ui/Button";
import { Chip } from "../../../../ui/Chip";
import { EmptyState } from "../../../../ui/EmptyState";
import { ListItem } from "../../../../ui/ListItem";
import { RatingStar } from "../../../../ui/RatingStars";
import { SearchField } from "../../../../ui/SearchField";
import { type BulkResult, useCatalogCommand, useCatalogProducts } from "../../catalog-api";
import { CatalogActions } from "./CatalogActions";
import { CatalogProductActions } from "./CatalogProductActions";
import { CatalogProductRow } from "./CatalogProductRow";
import { useCatalogNav } from "./navigation";

export const catalogStatus = { selling: "В продаже", unavailable: "Нет в наличии", hidden: "Скрыт" };
const filters = [
  { value: "all", label: "Все" },
  { value: "out_of_stock", label: "Нет в наличии" },
  { value: "low_stock", label: "Заканчиваются" },
  { value: "hidden", label: "Скрытые" },
  { value: "uncategorized", label: "Без категории" },
] as const;

let selectionBeforeStatistics: { href: string; rows: SellerProductRow[]; account: string } | undefined;

export function CatalogProducts({
  store,
  currency,
  canWrite,
  canReadSales,
  account,
  frame,
}: {
  store: string;
  currency: string;
  canWrite: boolean;
  canReadSales: boolean;
  account: string;
  frame: (children: ReactNode, footer?: ReactNode) => ReactNode;
}) {
  const nav = useCatalogNav(store);
  const [picked, setPicked] = useState<SellerProductRow[]>(() =>
    canWrite && selectionBeforeStatistics?.account === account && selectionBeforeStatistics.href === nav.location.href
      ? selectionBeforeStatistics.rows
      : [],
  );
  useEffect(() => {
    if (selectionBeforeStatistics?.href === nav.location.href) selectionBeforeStatistics = undefined;
  }, [nav.location.href]);
  const [action, setAction] = useState<{ rows: SellerProductRow[]; intent?: "pause" | "resume" }>();
  const command = useCatalogCommand<BulkResult>(store);
  const toast = useToast();
  const search = nav.params.get("q") ?? "";
  const filter = filters.find((row) => row.value === nav.params.get("filter"))?.value ?? "all";
  const category = nav.params.get("category") ?? undefined;
  const brand = nav.params.get("brand") ?? undefined;
  const query = useCatalogProducts(store, { filter, q: useDeferredValue(search), category, brand });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  function change(q: string, filter: string) {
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
  const footer = picked.length ? (
    <div className="flex gap-2">
      <Button onClick={() => setAction({ rows: picked })}>Действия</Button>
      <Button variant="secondary" onClick={() => setPicked([])}>
        Снять выбор
      </Button>
    </div>
  ) : (
    <Button full icon={<Plus size={18} />} onClick={() => openProduct("new")}>
      Добавить товар
    </Button>
  );
  return frame(
    <>
      {canWrite && (
        <ListItem title="Отзывы" icon={<RatingStar size={22} />} onClick={() => nav.open("/seller/reviews")} />
      )}
      <div className="[&_[data-field-surface]]:bg-card">
        <SearchField value={search} onChange={(q) => change(q, filter)} />
      </div>
      <fieldset aria-label="Фильтры товаров" className="flex flex-wrap gap-1">
        {filters.map((choice) => (
          <Chip
            key={choice.value}
            className="px-2! text-small!"
            selected={filter === choice.value}
            onClick={() => change(search, choice.value)}
          >
            {choice.label}
          </Chip>
        ))}
      </fieldset>
      <QueryBoundary query={query} template="list">
        {() =>
          items.length ? (
            <>
              <ul className="space-y-2">
                {items.map((row) => (
                  <li key={row.id} data-product-status={row.status} className="min-w-0 rounded-xl bg-card">
                    <div className="flex items-center">
                      <div className="min-w-0 flex-1">
                        <CatalogProductRow
                          row={row}
                          currency={currency}
                          canWrite={canWrite}
                          onOpen={() => openProduct(row.id)}
                          onReviews={() => nav.open("/seller/reviews", { product: row.id, productName: row.name })}
                        />
                      </div>
                      {canWrite && (
                        <label className="flex min-h-11 min-w-11 items-center justify-center">
                          <input
                            type="checkbox"
                            aria-label={`Выбрать товар: ${row.name}`}
                            className="size-5 accent-primary"
                            checked={picked.some((item) => item.id === row.id)}
                            onChange={(event) =>
                              setPicked(
                                event.target.checked ? [...picked, row] : picked.filter((item) => item.id !== row.id),
                              )
                            }
                          />
                        </label>
                      )}
                    </div>
                    <CatalogProductActions
                      row={row}
                      disabled={command.isPending}
                      canWrite={canWrite}
                      sale={() => switchSale(row)}
                      show={() => changeVisibility(row)}
                      statistics={
                        canReadSales
                          ? () => {
                              selectionBeforeStatistics = { href: nav.location.href, rows: picked, account };
                              nav.open(`/seller/statistics/products/${encodeURIComponent(row.id)}`, {
                                back: nav.location.href,
                              });
                            }
                          : undefined
                      }
                    />
                  </li>
                ))}
              </ul>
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
              title={search ? "Ничего не найдено" : "Товаров пока нет"}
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
          onClose={() => setAction(undefined)}
          onApplied={(applied) => setPicked((selection) => selection.filter((row) => !applied.includes(row.id)))}
        />
      )}
    </>,
    canWrite ? footer : undefined,
  );
}
