import { useEffect, useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { selectOffer } from "../../../shared/catalog/offer";
import type { CatalogFilters as Filters } from "../../../shared/contracts/catalog-list";
import type { MaterialDraft } from "../../../shared/contracts/materials";
import { HttpError } from "../../../shared/http-error";
import { Button } from "../../../ui/Button";
import { EmptyState } from "../../../ui/EmptyState";
import { Header } from "../../../ui/Header";
import { Price } from "../../../ui/Price";
import { ProductTile, type ProductTileProps } from "../../../ui/ProductTile";
import { CatalogFilters, resolveDocumentImage } from "../../catalog";
import { type Preview, usePreviewCollection, usePreviewProduct } from "../seller-api";

export function previewTiles(
  data: Preview["catalog"],
  open: (id: string) => void,
): (ProductTileProps & { id: string })[] {
  return data.items.flatMap((p) => {
    const offers = data.offers.items.filter((v) => v.productId === p.id && v.visible && v.priceMinor !== null);
    const variants = p.variants.flatMap((variant) => {
      const offer = offers.find((offer) => offer.id === variant.id);
      return offer ? [{ ...variant, ...offer, priceMinor: offer.priceMinor ?? 0 }] : [];
    });
    if (!variants.length) return [];
    const selected = selectOffer(variants, [], p.id);
    const variant = selected.variant;
    return [
      {
        id: p.id,
        name: p.name,
        unit: variant.name,
        variants: selected.multiple ? { label: selected.unit, open: () => open(p.id) } : undefined,
        from: selected.from,
        stock: variant.stock,
        image: resolveDocumentImage(p.image, bootstrap?.mediaOrigin ?? "") ?? undefined,
        amountMinor: variant.priceMinor,
        oldMinor: variant.oldPriceMinor ?? undefined,
        currency: data.offers.currency,
        href: "#",
        onOpen: () => open(p.id),
        readOnly: true,
        cart: { value: 0, max: variant.available ? (variant.stock ?? 999) : 0, onChange: () => {} },
      },
    ];
  });
}
export function PreviewCollection({
  store,
  draft,
  open,
  onBack,
  onDenied,
}: {
  store: string;
  draft: MaterialDraft;
  open: (id: string) => void;
  onBack: () => void;
  onDenied: () => void;
}) {
  const [filters, setFilters] = useState<Filters>({}),
    [pending, setPending] = useState<Filters>();
  const query = usePreviewCollection(store, draft, filters, true),
    preview = usePreviewCollection(store, draft, pending ?? filters, !!pending);
  useEffect(() => {
    if (query.error instanceof HttpError && [401, 403].includes(query.error.status)) onDenied();
  }, [query.error, onDenied]);
  const page = query.data?.pages[0];
  return (
    <div className="collection14 space-y-3 p-3">
      <Header title={draft.title || "Подборка"} onBack={onBack} />
      {page && (
        <CatalogFilters
          filters={filters}
          categories={page.categories.filter((c) => !c.parentId && c.hasProducts)}
          brands={page.brands.filter((b) => b.hasProducts)}
          currency={page.offers.currency}
          count={page.count}
          previewCount={preview.data?.pages[0]?.count ?? null}
          pending={!!pending && preview.isFetching}
          onDraft={setPending}
          onApply={setFilters}
        />
      )}
      <QueryBoundary query={query} template="catalog">
        {() =>
          page?.count === 0 ? (
            <EmptyState
              title="0 товаров"
              action="Сбросить фильтры"
              onAction={() => setFilters({ sort: filters.sort })}
            />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {query.data?.pages
                .flatMap((p) => previewTiles(p, open))
                .map(({ id, ...p }) => (
                  <ProductTile key={id} {...p} />
                ))}
            </div>
          )
        }
      </QueryBoundary>
      {query.hasNextPage && (
        <Button full variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          Показать ещё
        </Button>
      )}
    </div>
  );
}
export function PreviewProduct({
  store,
  id,
  onBack,
  onDenied,
}: {
  store: string;
  id: string;
  onBack: () => void;
  onDenied: () => void;
}) {
  const query = usePreviewProduct(store, id);
  useEffect(() => {
    if (query.error instanceof HttpError && [401, 403].includes(query.error.status)) onDenied();
  }, [query.error, onDenied]);
  return (
    <div className="space-y-3 p-3">
      <Header title="Товар" onBack={onBack} />
      <QueryBoundary query={query} template="product">
        {(p) => (
          <>
            {p.images[0] && (
              <img
                className="aspect-square w-full rounded-xl object-cover"
                src={resolveDocumentImage(p.images[0], bootstrap?.mediaOrigin ?? "")?.src}
                alt={p.name}
              />
            )}
            <h1 className="text-title-1">{p.name}</h1>
            <p className="text-meta text-muted-foreground">{p.variants[0]?.name}</p>
            {p.variants[0] && <Price amountMinor={p.variants[0].priceMinor} currency={p.currency} size="display" />}
            <p className="text-body text-foreground-body">{p.description}</p>
            <p className="text-small text-muted-foreground">Покупка недоступна в предпросмотре</p>
          </>
        )}
      </QueryBoundary>
    </div>
  );
}
