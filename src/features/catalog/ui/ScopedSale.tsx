import { useBlocker, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { CatalogTemplate } from "../../../app/templates/CatalogTemplate";
import { storefrontProducts } from "../../../shared/catalog/model";
import { AnchoredPopover } from "../../../ui/AnchoredPopover";
import { ProductTile } from "../../../ui/ProductTile";
import { TopupVariantRows, useCart, useCartRecalculating, useTopupBuyer, useTopupProducts } from "../../cart";
import { toTiles } from "./toTiles";

export function ScopedSale({ offer }: { offer: string }) {
  const epoch = useTopupBuyer();
  return <OfferProducts key={`${epoch}:${offer}`} {...{ offer, epoch }} />;
}

function OfferProducts({ offer, epoch }: { offer: string; epoch: number }) {
  const cart = useCart();
  const checking = useCartRecalculating() || cart.query.isFetching || cart.query.isError;
  const version = [cart.query.dataUpdatedAt];
  const query = useTopupProducts(epoch, { offer }, version, !checking);
  const [selection, select] = useState<{ id: string; anchor: HTMLElement | null }>();
  const navigate = useNavigate();
  const title = query.data?.pages[0]?.title ?? "Товары по акции";
  const currency = query.data?.pages[0]?.currency;
  const products =
    query.data?.pages.flatMap((page) =>
      page.products.flatMap(({ tile, offers }) => storefrontProducts([tile], offers)),
    ) ?? [];
  const picker = selection && products.some(({ id }) => id === selection.id) ? selection : undefined;
  useBlocker({
    shouldBlockFn: ({ action }) => {
      if (action !== "BACK" && action !== "GO") return false;
      select(undefined);
      return true;
    },
    disabled: !picker,
    enableBeforeUnload: false,
  });
  return (
    <>
      <CatalogTemplate
        title={title}
        state={{
          query,
          empty: !query.isPending && !products.length,
          emptyTitle: "Сейчас нет подходящих товаров",
          emptyDescription: "",
          onEmpty: () => void navigate({ to: "/cart" }),
        }}
        onLoadMore={query.hasNextPage ? () => void query.fetchNextPage() : undefined}
        loadingMore={query.isFetchingNextPage}
      >
        {currency &&
          toTiles({
            products,
            currency,
            cart,
            choose: (id) =>
              select({ id, anchor: document.activeElement instanceof HTMLElement ? document.activeElement : null }),
          }).map(({ id, ...tile }) => (
            <ProductTile
              key={id}
              {...tile}
              cart={{ ...tile.cart, disabled: tile.cart.disabled || checking || query.isFetching }}
            />
          ))}
      </CatalogTemplate>
      {picker && currency && (
        <AnchoredPopover anchor={picker.anchor} title="Выберите фасовку" onClose={() => select(undefined)}>
          <TopupVariantRows
            product={picker.id}
            {...{ offer, epoch, version, currency }}
            blocked={checking || query.isFetching}
          />
        </AnchoredPopover>
      )}
    </>
  );
}
