import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";
import { Header } from "../../../app/shell/Header";
import { CatalogTemplate } from "../../../app/templates/CatalogTemplate";
import { TemplatePending } from "../../../app/templates/TemplatePending";
import { storefrontProducts } from "../../../shared/catalog/model";
import type { CatalogFilters as Filters } from "../../../shared/contracts/catalog-list";
import { HttpError } from "../../../shared/http-error";
import { shopKey } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { EmptyState } from "../../../ui/EmptyState";
import { ProductTile } from "../../../ui/ProductTile";
import { useCart } from "../../cart";
import { readFilterParams, validFilterRange } from "../filter-params";
import { useSales } from "../storefront-offers-api";
import { CatalogFilters } from "./CatalogFilters";
import { VariantsSheet } from "./DeferredVariantsSheet";
import { toTiles } from "./toTiles";

const ScopedSale = lazy(() => import("./ScopedSale").then(({ ScopedSale }) => ({ default: ScopedSale })));

export function SaleScreen() {
  const { offer } = useSearch({ from: "/sales" });
  return offer ? (
    <Suspense fallback={<TemplatePending template="catalog" />}>
      <ScopedSale offer={offer} />
    </Suspense>
  ) : (
    <SaleProducts />
  );
}

function SaleProducts() {
  const params = useSearch({ strict: false }) as Filters & { variants?: string };
  const filters = readFilterParams(params);
  const [draft, setDraft] = useState<Filters>();
  const query = useSales(filters);
  const preview = useSales(draft, !!draft && validFilterRange(draft));
  const cart = useCart();
  const navigate = useNavigate();
  const client = useQueryClient();
  const data = query.data?.pages[0];
  const active = !!(
    filters.min !== undefined ||
    filters.max !== undefined ||
    filters.brands ||
    filters.cat ||
    filters.inStock
  );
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
  const conflict = query.error instanceof HttpError && query.error.code === "VERSION_CONFLICT";
  const products = query.data?.pages.flatMap((page) => storefrontProducts(page.items, page.offers.items)) ?? [];
  const tiles = data
    ? toTiles({
        products,
        currency: data.offers.currency,
        cart,
        publicPrice: true,
        preferred: Object.assign({}, ...(query.data?.pages.map((p) => p.preferred) ?? [])),
        choose: (id) => void navigate({ to: ".", search: (p) => ({ ...p, variants: id }), resetScroll: false }),
      })
    : [];
  return (
    <>
      <CatalogTemplate
        title="Скидки"
        header={
          <div className="r2-header">
            <Header title="Скидки" titleClassName="r2-title" headingLevel={1} />
          </div>
        }
        state={{ query, empty: false }}
        toolbar={
          data &&
          (products.length > 0 || active) && (
            <CatalogFilters
              filters={filters}
              defaultSortLabel="По размеру скидки"
              categories={data.categories.filter((c) => !c.parentId && c.hasProducts)}
              brands={data.brands}
              currency={data.offers.currency}
              count={data.count}
              previewCount={preview.data?.pages[0]?.count ?? null}
              pending={!!draft && preview.isFetching}
              onDraft={setDraft}
              onApply={apply}
            />
          )
        }
        onLoadMore={!conflict && query.hasNextPage ? () => void query.fetchNextPage() : undefined}
        loadingMore={query.isFetchingNextPage}
      >
        {!tiles.length && (
          <div className="col-span-2">
            <EmptyState
              title={active ? "По этим фильтрам ничего не найдено" : "Сейчас скидок нет"}
              action={active ? "Сбросить фильтры" : "В каталог"}
              onAction={() => (active ? apply({}) : void navigate({ to: "/categories" }))}
            />
          </div>
        )}
        {tiles.map(({ id, ...tile }) => (
          <ProductTile
            key={id}
            {...tile}
            cart={{
              ...tile.cart,
              disabled:
                tile.cart.disabled ||
                query.isFetching ||
                query.isError ||
                (data?.validUntil != null && Date.now() >= data.validUntil),
            }}
          />
        ))}
      </CatalogTemplate>
      {query.isFetchNextPageError && (
        <Button
          onClick={() =>
            conflict
              ? void client.resetQueries({
                  queryKey: ["shop", shopKey, "storefront-offers", "sale", filters],
                  exact: true,
                })
              : void query.fetchNextPage()
          }
        >
          {conflict ? "Обновить список" : "Повторить"}
        </Button>
      )}
      {params.variants && <VariantsSheet id={params.variants} />}
    </>
  );
}
