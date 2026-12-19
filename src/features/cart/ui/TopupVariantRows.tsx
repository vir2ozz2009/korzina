import { Plus } from "lucide-react";
import { quantityState } from "../../../shared/catalog/quantity";
import type { CartLine } from "../../../shared/contracts/cart";
import type { TopupTile } from "../../../shared/contracts/cart-topup";
import { AddToCart } from "../../../ui/AddToCart";
import { Button } from "../../../ui/Button";
import { IconButton } from "../../../ui/IconButton";
import { Price } from "../../../ui/Price";
import { useCart } from "../CartProvider";
import { useTopupProducts } from "../topup-api";

export function topupLine(product: TopupTile, id: string, quantity: number): CartLine | undefined {
  const variant = product.tile.variants.find((item) => item.id === id);
  const offer = product.offers.find((item) => item.id === id);
  if (!variant || !offer || offer.priceMinor === null) return;
  return {
    variantId: id,
    productId: product.tile.id,
    name: product.tile.name,
    categoryId: product.tile.categoryId,
    unit: variant.name,
    image: product.tile.image,
    quantity,
    priceMinor: offer.priceMinor,
    stock: offer.stock,
    available: offer.available,
  };
}

export function TopupVariantRows({
  product,
  goal,
  offer,
  epoch,
  version,
  blocked,
  currency,
  change,
}: {
  product: string;
  goal?: string;
  offer?: string;
  epoch: number;
  version: readonly number[];
  blocked: boolean;
  currency: string;
  change?: (line: CartLine, quantity: number) => void;
}) {
  const cart = useCart();
  const query = useTopupProducts(epoch, { product, goal, offer }, version, !blocked);
  const lines = cart.query.data?.lines ?? [];
  const rows = query.data?.pages.flatMap((page) => page.products) ?? [];
  const disabled =
    blocked || query.isFetching || query.isError || cart.pendingProducts.has(product) || !cart.query.data;
  return (
    <div className="ct-variants b2-variant-rows" aria-busy={query.isFetching || undefined}>
      {rows.flatMap((row) =>
        row.tile.variants.map(({ id, name }) => {
          const quantity = lines.find((line) => line.variantId === id)?.quantity ?? 0;
          const line = topupLine(row, id, quantity);
          if (!line) return null;
          const state = quantityState(line, quantity, lines.length);
          const update = (next: number) => (change ? change(line, next) : cart.change(line, next, currency));
          return (
            <div key={id} className="b2-variant-row">
              <div className="b2-variant-label">
                <strong title={name}>{name}</strong>
              </div>
              <div className="b2-variant-price">
                <Price currency={currency} amountMinor={line.priceMinor} size="label" />
              </div>
              <div className="b2-variant-action">
                {quantity ? (
                  <AddToCart
                    value={quantity}
                    max={state.max}
                    disabled={disabled}
                    limitReason={null}
                    onChange={update}
                  />
                ) : (
                  <IconButton
                    background="card"
                    aria-label={`Добавить ${name}`}
                    disabled={disabled || state.max <= 0}
                    onClick={() => update(1)}
                  >
                    <Plus size={20} />
                  </IconButton>
                )}
              </div>
            </div>
          );
        }),
      )}
      {query.isPending && (
        <p role="status" className="text-small">
          Загрузка…
        </p>
      )}
      {query.isError ? (
        <Button variant="secondary" onClick={() => void query.refetch()}>
          Повторить
        </Button>
      ) : query.hasNextPage ? (
        <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          Показать ещё
        </Button>
      ) : (
        !query.isPending &&
        !rows.length && (
          <p role="status" className="text-small">
            Подходящих фасовок нет
          </p>
        )
      )}
    </div>
  );
}
