import { Plus } from "lucide-react";
import type { Cart } from "../../../shared/contracts/cart";
import type { TopupTile } from "../../../shared/contracts/cart-topup";
import { IconButton } from "../../../ui/IconButton";
import { Price } from "../../../ui/Price";
import { ProductImage } from "../../../ui/ProductImage";
import { topupLine } from "./TopupVariantRows";

export function TopupMini({
  product,
  cart,
  currency,
  blocked,
  open,
  choose,
  add,
}: {
  product: TopupTile;
  cart: Cart;
  currency: string;
  blocked: boolean;
  open: () => void;
  choose: (anchor: HTMLButtonElement) => void;
  add: (line: NonNullable<ReturnType<typeof topupLine>>) => void;
}) {
  const { tile } = product;
  const multiple = product.variantCount > 1;
  const quantity = cart.lines.reduce((count, line) => count + (line.productId === tile.id ? line.quantity : 0), 0);
  const first = product.offers[0];
  const line =
    first && topupLine(product, first.id, cart.lines.find(({ variantId }) => variantId === first.id)?.quantity ?? 0);
  if (!line) return null;
  return (
    <article className="ct-mini" data-product-id={tile.id}>
      <button type="button" className="ct-mini-open" aria-label={`Открыть ${tile.name}`} onClick={open}>
        <span className="ct-mini-photo">
          <ProductImage image={tile.image} alt="" sizes="80px" className="w-20" />
        </span>
        <span className="ct-mini-price">
          <Price amountMinor={line.priceMinor} currency={currency} size="label" from={multiple} />
        </span>
        <span className="ct-mini-name" title={tile.name}>
          {tile.name}
        </span>
      </button>
      <IconButton
        background="card"
        className={`ct-mini-add ${quantity ? "ct-mini-added" : ""}`}
        aria-label={
          multiple
            ? `Выбрать фасовку: ${tile.name}`
            : `Добавить ${tile.name}${quantity ? `. В корзине ${quantity}` : ""}`
        }
        aria-haspopup={multiple ? "dialog" : undefined}
        aria-disabled={blocked || undefined}
        onClick={(event) => {
          if (blocked) return;
          if (multiple) choose(event.currentTarget);
          else add(line);
        }}
      >
        <span className="ct-mini-add-face">{quantity || <Plus size={18} />}</span>
      </IconButton>
    </article>
  );
}
