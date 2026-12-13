import { useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { storefrontProducts } from "../../../shared/catalog/model";
import type { CatalogFilters as Filters } from "../../../shared/contracts/catalog-list";
import { errorKind } from "../../../shared/http-error";
import { EmptyState } from "../../../ui/EmptyState";
import { ProductTile } from "../../../ui/ProductTile";
import { StorefrontState } from "../../../ui/StorefrontState";
import type { useCart } from "../../cart";
import { validFilterRange } from "../filter-params";
import { useProductList } from "../list-api";
import { useShoppingMatches } from "../search-api";
import { CatalogFilters } from "./CatalogFilters";
import { asksForPackSize } from "./search-pack-size";
import { toTiles } from "./toTiles";
export function ShoppingResults({
  query,
  filters,
  apply,
  openGroup,
  cart,
  offline,
  choose,
  remember,
}: {
  query: string;
  filters: Filters;
  apply: (f: Filters) => void;
  openGroup: (term: string) => void;
  offline: boolean;
  cart: ReturnType<typeof useCart>;
  choose: (id: string) => void;
  remember: () => void;
}) {
  const navigate = useNavigate();
  const base = useShoppingMatches(query, true);
  const result = useShoppingMatches(query, true, filters);
  const [draft, setDraft] = useState<Filters>();
  const preview = useShoppingMatches(query, !!draft && validFilterRange(draft), draft);
  const navigation = useProductList("all");
  if (result.isPending && !offline) return <StorefrontState state="loading" />;
  if (!result.data || !base.data || errorKind(result.error) === "access" || errorKind(base.error) === "access")
    return (
      <EmptyState
        title={offline ? "Нет соединения" : "Не удалось выполнить поиск"}
        action="Повторить"
        onAction={() => {
          void result.refetch();
          void base.refetch();
        }}
      />
    );
  const { items, offers, groups } = result.data;
  const byId = new Map(items.map((i) => [i.id, i]));
  const missing = base.data.groups
    .filter((g) => !g.ids.length)
    .map((g) => g.term.charAt(0).toLocaleUpperCase("ru") + g.term.slice(1));
  const shown = groups.filter((g) => g.ids.some((id) => byId.has(id)));
  const active = !!(
    filters.min !== undefined ||
    filters.max !== undefined ||
    filters.cat ||
    filters.brands ||
    filters.inStock
  );
  return (
    <section className="r2-search-results">
      {(shown.length > 0 || missing.length > 0) && (
        <div className="r2-missing-row">
          {missing.length > 0 && <p className="r2-missing">Не нашли: {missing.join(", ")}</p>}
          {shown.length > 0 && (
            <CatalogFilters
              onlyFilters
              filters={filters}
              categories={navigation.data?.pages[0]?.categories.filter((c) => !c.parentId && c.hasProducts) ?? []}
              brands={navigation.data?.pages[0]?.brands ?? []}
              currency={offers.currency}
              count={null}
              previewCount={draft ? new Set(preview.data?.groups.flatMap((g) => g.ids) ?? []).size : null}
              pending={!!draft && preview.isFetching}
              onDraft={setDraft}
              onApply={apply}
            />
          )}
        </div>
      )}
      {!shown.length ? (
        <EmptyState
          title={active ? "По этим фильтрам ничего не найдено" : "Ничего не нашли"}
          description={active ? undefined : "Попробуйте другое название, бренд или категорию"}
          action={active ? "Сбросить фильтры" : undefined}
          onAction={active ? () => apply({}) : undefined}
        />
      ) : (
        <div className="r2-groups">
          {shown.map((group) => {
            const tiles = toTiles({
              products: storefrontProducts(
                group.ids.flatMap((id) => {
                  const i = byId.get(id);
                  return i ? [i] : [];
                }),
                offers.items,
              ),
              currency: offers.currency,
              cart,
              choose,
              preferred: group.preferred,
            });
            const label = group.term.charAt(0).toLocaleUpperCase("ru") + group.term.slice(1);
            return (
              <section key={group.term} className="r2-group">
                <div className="r2-section-heading">
                  <h2>{label}</h2>
                  {tiles.length === 4 && (
                    <button
                      type="button"
                      onClick={() => {
                        remember();
                        openGroup(group.term);
                      }}
                    >
                      Все <ChevronRight size={16} />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {tiles.map(({ id, ...tile }) => (
                    <div key={id} className="min-w-0">
                      <ProductTile
                        {...tile}
                        onOpen={() => {
                          remember();
                          void navigate({ href: tile.href });
                        }}
                      />
                      {asksForPackSize(group.term) && !group.preferred[id] && (
                        <p className="text-small text-muted-foreground">Проверьте фасовку</p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
