import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { Header } from "../../../app/shell/Header";
import { CatalogTemplate } from "../../../app/templates/CatalogTemplate";
import { storefrontProducts } from "../../../shared/catalog/model";
import type { CatalogScope, CatalogFilters as Filters } from "../../../shared/contracts/catalog-list";
import { HttpError } from "../../../shared/http-error";
import { ErrorState } from "../../../ui/AsyncErrorState";
import { Button } from "../../../ui/Button";
import { Chip } from "../../../ui/Chip";
import { EmptyState } from "../../../ui/EmptyState";
import { ProductTile } from "../../../ui/ProductTile";
import { useCart } from "../../cart";
import { readFilterParams, validFilterRange } from "../filter-params";
import { productListKey, useProductList } from "../list-api";
import { CatalogFilters } from "./CatalogFilters";

import { VariantsSheet } from "./DeferredVariantsSheet";
import { toTiles } from "./toTiles";
export function ProductList({
  scope,
  categoryId,
  onSelect,
  title,
}: {
  scope: CatalogScope;
  title?: string;
  categoryId?: string;
  onSelect?: (id?: string) => void;
}) {
  const parameters = useSearch({ strict: false }) as Filters & { variants?: string };
  const filters = { ...readFilterParams(parameters), ...(categoryId ? { cat: undefined } : {}) };
  const hasFilters = !!(
    filters.min !== undefined ||
    filters.max !== undefined ||
    filters.cat ||
    filters.brands ||
    filters.inStock
  );
  const [draft, setDraft] = useState<Filters>();
  const list = useProductList(scope, filters);
  const client = useQueryClient();
  const reordered =
    list.isFetchNextPageError && list.error instanceof HttpError && list.error.code === "VERSION_CONFLICT";
  const preview = useProductList(scope, draft, !!draft && validFilterRange(draft));
  const document = list.data?.pages[0];
  const navigate = useNavigate();
  const cart = useCart();
  const search = parameters;
  const category = document?.categories.find((item) => item.id === categoryId);
  const brand = scope.startsWith("brand:") ? document?.brands.find((item) => item.id === scope.slice(6)) : undefined;
  const selected = scope.startsWith("category:") ? scope.slice(9) : undefined;
  const invalid =
    !!document &&
    !!categoryId &&
    (!category ||
      (selected !== categoryId &&
        !document.categories.some((item) => item.id === selected && item.parentId === categoryId)));
  const products = (list.data?.pages ?? []).flatMap((page) => storefrontProducts(page.items, page.offers.items));
  const unavailable = invalid || (list.error instanceof HttpError && list.error.status === 404);
  const count = document?.count ?? (list.hasNextPage ? null : products.length);
  const previewTotal = preview.data?.pages[0]?.count ?? preview.data?.pages[0]?.items.length ?? null;
  const apply = (value: Filters) =>
    void navigate({
      to: ".",
      search: (previous) => ({
        ...previous,
        sort: undefined,
        min: undefined,
        max: undefined,
        brands: undefined,
        cat: undefined,
        inStock: undefined,
        ...value,
      }),
      resetScroll: false,
    });
  const home = () => void navigate({ to: "/" });
  let content: ReactNode = null;
  if (unavailable)
    content = (
      <EmptyState
        title={scope.startsWith("collection:") ? "Подборка недоступна" : "Раздел недоступен"}
        description=""
        action="На главную"
        onAction={home}
      />
    );
  else
    content =
      document &&
      toTiles({
        products,
        currency: document.offers.currency,
        cart,
        choose: (id) =>
          void navigate({ to: ".", search: (previous) => ({ ...previous, variants: id }), resetScroll: false }),
      }).map(({ id, ...props }) => <ProductTile key={id} {...props} />);
  if (!unavailable && !products.length && !list.isPending && hasFilters) {
    content = (
      <div className="col-span-2">
        <EmptyState
          title="По этим фильтрам ничего не найдено"
          description="Измените цену или сбросьте фильтры"
          action="Сбросить фильтры"
          onAction={() => apply({ sort: filters.sort })}
        />
      </div>
    );
  }
  return (
    <>
      <CatalogTemplate
        title={title ?? category?.name ?? brand?.name ?? "Все товары"}
        header={
          <div className="r2-header">
            <Header
              title={title ?? category?.name ?? brand?.name ?? "Все товары"}
              titleClassName="r2-title"
              headingLevel={brand ? 2 : 1}
            />
          </div>
        }
        layout={unavailable ? "list" : "grid"}
        state={
          unavailable
            ? undefined
            : {
                query: list,
                empty: !hasFilters && !list.isPending && !products.length && !list.hasNextPage,
                emptyTitle: "Здесь пока пусто",
                emptyDescription: "",
                onEmpty: home,
              }
        }
        toolbar={
          !unavailable && (
            <>
              {category && onSelect && document?.categories.some((c) => c.parentId === categoryId && c.hasProducts) && (
                <nav className="flex gap-2 overflow-x-auto" aria-label="Подкатегории">
                  <Chip selected={selected === categoryId} onClick={() => onSelect()}>
                    Все
                  </Chip>
                  {document?.categories
                    .filter((item) => item.parentId === categoryId && item.hasProducts)
                    .map((item) => (
                      <Chip key={item.id} selected={selected === item.id} onClick={() => onSelect(item.id)}>
                        {item.name}
                      </Chip>
                    ))}
                </nav>
              )}
              {document && (products.length > 0 || hasFilters) && (
                <CatalogFilters
                  filters={filters}
                  hideCategory={!!categoryId}
                  categories={document.categories.filter(
                    (c) => c.hasProducts && (categoryId ? c.parentId === categoryId : !c.parentId),
                  )}
                  brands={document.brands.filter((b) => b.hasProducts)}
                  currency={document.offers.currency}
                  count={count}
                  previewCount={previewTotal}
                  pending={!!draft && preview.isFetching}
                  onDraft={setDraft}
                  onApply={apply}
                />
              )}
            </>
          )
        }
        onLoadMore={!unavailable && !reordered && list.hasNextPage ? () => void list.fetchNextPage() : undefined}
        loadingMore={list.isFetchingNextPage}
      >
        {content}
      </CatalogTemplate>
      {reordered ? (
        <div className="space-y-2 px-3">
          <p role="status">Каталог обновился. Обновите список.</p>
          <Button
            full
            variant="secondary"
            onClick={() => void client.resetQueries({ queryKey: productListKey(scope, filters), exact: true })}
          >
            Обновить список
          </Button>
        </div>
      ) : (
        list.isFetchNextPageError && <ErrorState error={list.error} onRetry={() => void list.fetchNextPage()} />
      )}
      {cart.query.isError && <ErrorState error={cart.query.error} onRetry={() => void cart.query.refetch()} />}
      {search.variants && <VariantsSheet id={search.variants} />}
    </>
  );
}
