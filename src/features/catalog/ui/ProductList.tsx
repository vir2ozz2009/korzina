import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { lazy, type ReactNode, Suspense, useState } from "react";
import { CatalogTemplate } from "../../../app/templates/CatalogTemplate";
import { storefrontProducts } from "../../../shared/catalog/model";
import {
  type CatalogScope,
  type CatalogFilters as Filters,
  usesLiveSelection,
} from "../../../shared/contracts/catalog-list";
import { HttpError } from "../../../shared/http-error";
import { ErrorState } from "../../../ui/AsyncErrorState";
import { BrandTile } from "../../../ui/BrandTile";
import { Button } from "../../../ui/Button";
import { Chip } from "../../../ui/Chip";
import { EmptyState } from "../../../ui/EmptyState";
import { ProductTile } from "../../../ui/ProductTile";
import { useCart } from "../../cart";
import { ActiveOrders } from "../../orders";
import { readFilterParams } from "../filter-params";
import { productListKey, useProductList } from "../list-api";
import { CatalogFilters } from "./CatalogFilters";
import { CatalogTabs } from "./CatalogTabs";
import { toTiles } from "./toTiles";

const VariantsSheet = lazy(() => import("./VariantsSheet").then((module) => ({ default: module.VariantsSheet })));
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
  const filters = readFilterParams(parameters);
  const [draft, setDraft] = useState<Filters>();
  const list = useProductList(scope, filters);
  const client = useQueryClient();
  const reordered =
    list.isFetchNextPageError && list.error instanceof HttpError && list.error.code === "VERSION_CONFLICT";
  const preview = useProductList(
    scope,
    draft,
    !!draft && (draft.min === undefined || draft.max === undefined || draft.min <= draft.max),
  );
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
  if (!unavailable && !products.length && !list.isPending && usesLiveSelection(filters)) {
    content = (
      <div className="col-span-2">
        <EmptyState
          title="0 товаров"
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
        layout={unavailable ? "list" : "grid"}
        state={
          unavailable
            ? undefined
            : {
                query: list,
                empty: !usesLiveSelection(filters) && !list.isPending && !products.length && !list.hasNextPage,
                emptyTitle: "Здесь пока пусто",
                emptyDescription: "",
                onEmpty: home,
              }
        }
        toolbar={
          !unavailable && (
            <>
              <ActiveOrders />
              {scope === "all" && <CatalogTabs active="/catalog" />}
              {brand && (
                <div className="flex items-center gap-3 rounded-xl bg-card p-3">
                  <BrandTile
                    name={brand.name}
                    logo={typeof brand.image === "string" ? brand.image : brand.image?.src}
                  />
                  <span className="min-w-0 text-title-3">{brand.name}</span>
                </div>
              )}
              {category && onSelect && (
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
              {document && (
                <CatalogFilters
                  filters={filters}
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
      {search.variants && (
        <Suspense fallback={null}>
          <VariantsSheet id={search.variants} />
        </Suspense>
      )}
    </>
  );
}
