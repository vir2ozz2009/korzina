import { useState } from "react";
import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import type { CatalogTile } from "../../../shared/contracts/catalog";
import type { OrderLine } from "../../../shared/contracts/order-changes";
import { ruPlural } from "../../../shared/ru-plural";
import { AddToCart } from "../../../ui/AddToCart";
import { Button } from "../../../ui/Button";
import { Chip } from "../../../ui/Chip";
import { EmptyState } from "../../../ui/EmptyState";
import { Price } from "../../../ui/Price";
import { ProductImage } from "../../../ui/ProductImage";
import { ProductTile } from "../../../ui/ProductTile";
import { imageSource } from "../../../ui/product-image";
import { SearchField } from "../../../ui/SearchField";
import { Sheet } from "../../../ui/Sheet";
import { useCatalog, useCatalogSearch, useOffers } from "../../catalog";

export function BuyerPicker({
  base,
  draft,
  update,
  minimum,
}: {
  base: BuyerOrder;
  draft: OrderLine[];
  update: (line: OrderLine, quantity: number) => void;
  minimum: (line: OrderLine) => number;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [selected, setSelected] = useState<{ product: CatalogTile; variants: boolean }>();
  const catalog = useCatalog();
  const pages = catalog.data?.pages ?? [];
  const live = useOffers(pages);
  const search = useCatalogSearch(query, category ? { cat: category } : {}, query.length >= 2);
  const found = query.length >= 2 ? search.data : undefined;
  const offers = found?.offers.items ?? live.data?.items ?? [];
  const items =
    found?.items ??
    pages
      .flatMap((page) => page.items)
      .filter(
        (item) =>
          (!category || item.categoryId === category) &&
          (!query || item.name.toLocaleLowerCase("ru").includes(query.toLocaleLowerCase("ru"))),
      );
  const categories = pages[0]?.categories ?? [];
  const lineFor = (product: CatalogTile, variant: CatalogTile["variants"][number]): OrderLine => {
    const old = base.lines.find((line) => line.variantId === variant.id);
    const current = draft.find((line) => line.variantId === variant.id);
    const offer = offers.find((offer) => offer.id === variant.id);
    return {
      ...(old ?? current),
      productId: product.id,
      variantId: variant.id,
      name: product.name,
      unit: variant.name,
      image: product.image ?? undefined,
      priceMinor: old?.priceMinor ?? offer?.oldPriceMinor ?? offer?.priceMinor ?? 0,
      quantity: current?.quantity ?? 0,
      totalMinor: current?.totalMinor ?? 0,
    };
  };
  const maxFor = (line: OrderLine) => {
    const offer = offers.find((offer) => offer.id === line.variantId);
    const saved = base.lines.find((item) => item.variantId === line.variantId)?.quantity ?? 0;
    return offer?.available ? Math.min(999, (offer.stock ?? 999) + saved) : saved;
  };
  const chosen = selected?.product;
  return (
    <>
      <div className="c153-picker-toolbar">
        <SearchField value={query} onChange={setQuery} />
        <fieldset className="flex gap-2 overflow-auto py-2" aria-label="Категории">
          <Chip selected={!category} onClick={() => setCategory("")}>
            Все
          </Chip>
          {categories.map((item) => (
            <Chip key={item.id} selected={category === item.id} onClick={() => setCategory(item.id)}>
              {item.name}
            </Chip>
          ))}
        </fieldset>
      </div>
      <div className="c153-picker-products grid grid-cols-2 gap-3">
        {items.map((product) => {
          const variants = product.variants;
          const variant =
            variants.find((item) => (draft.find((line) => line.variantId === item.id)?.quantity ?? 0) > 0) ??
            variants.toSorted(
              (a, b) =>
                (offers.find((o) => o.id === a.id)?.priceMinor ?? Infinity) -
                (offers.find((o) => o.id === b.id)?.priceMinor ?? Infinity),
            )[0];
          if (!variant) return null;
          const line = lineFor(product, variant);
          const multiple = variants.length > 1;
          const empty =
            multiple && !variants.some((item) => (draft.find((line) => line.variantId === item.id)?.quantity ?? 0) > 0);
          const openVariants = () => setSelected({ product, variants: true });
          return (
            <ProductTile
              key={product.id}
              name={product.name}
              image={product.image ?? undefined}
              href="#product"
              onOpen={() => setSelected({ product, variants: false })}
              unit={variant.name}
              quantityKey={variant.id}
              context="В заказе"
              variants={
                multiple
                  ? {
                      label: `${variants.length} ${ruPlural(variants.length, "фасовка", "фасовки", "фасовок")}`,
                      open: openVariants,
                    }
                  : undefined
              }
              amountMinor={line.priceMinor}
              from={empty}
              currency={base.currency}
              cart={{
                value: line.quantity,
                max: maxFor(line),
                min: minimum(line),
                onChooseVariant: empty ? openVariants : undefined,
                onChange: (quantity) => update(line, quantity),
              }}
            />
          );
        })}
      </div>
      {(search.isFetching || catalog.isPending || live.isPending) && <p role="status">Загрузка…</p>}
      {(search.error || catalog.error || live.error) && (
        <Button
          full
          variant="secondary"
          onClick={() => {
            void catalog.refetch();
            void live.refetch();
            void search.refetch();
          }}
        >
          Повторить
        </Button>
      )}
      {!items.length && !catalog.isPending && !search.isFetching && (
        <EmptyState
          title="Ничего не найдено"
          description="Попробуйте другой запрос"
          action="Очистить поиск"
          onAction={() => {
            setQuery("");
            setCategory("");
          }}
        />
      )}
      {!query && catalog.hasNextPage && (
        <Button
          full
          variant="secondary"
          loading={catalog.isFetchingNextPage}
          onClick={() => void catalog.fetchNextPage()}
        >
          Показать ещё
        </Button>
      )}
      {chosen && (
        <Sheet
          open
          title={selected.variants ? "Выберите фасовку" : chosen.name}
          onOpenChange={(open) => {
            if (!open) setSelected(undefined);
          }}
        >
          <div className="space-y-3">
            {selected.variants ? (
              <h2 className="text-title-3">{chosen.name}</h2>
            ) : (
              <ProductImage {...imageSource(chosen.image ?? undefined)} alt={chosen.name} className="mx-auto w-40" />
            )}
            {chosen.variants.map((variant) => {
              const line = lineFor(chosen, variant);
              return (
                <div key={variant.id} className="space-y-2 rounded-lg bg-input p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-meta">{variant.name}</span>
                    <Price currency={base.currency} amountMinor={line.priceMinor} />
                  </div>
                  <AddToCart
                    value={line.quantity}
                    min={minimum(line)}
                    max={maxFor(line)}
                    onChange={(quantity) => update(line, quantity)}
                  />
                </div>
              );
            })}
            <Button full variant="secondary" onClick={() => setSelected(undefined)}>
              К товарам
            </Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
