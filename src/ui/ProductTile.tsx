import type { ReactNode } from "react";
import type { AddToCartProps } from "./AddToCart";
import { Price, type PriceProps } from "./Price";
import { ProductImage } from "./ProductImage";
import type { ProductImageValue } from "./product-image";
import { RatingStar } from "./RatingStar";
import { TileCounter } from "./TileCounter";
export interface ProductTileProps extends PriceProps {
  name: string;
  unit: string;
  image: ProductImageValue | null;
  href: string;
  onOpen?: () => void;
  cart: AddToCartProps;
  rating?: string;
  action?: ReactNode;
  purchaseAction?: ReactNode;
  priceLabel?: ReactNode;
  stock?: number | null;
  readOnly?: boolean;
  favoriteLabel?: string;
  promotion?: string;
  quantityKey?: string;
  variants?: {
    label: string;
    open: () => void;
  };
  badges?: string[];
  unknown?: boolean;
  error?: boolean;
  context?: string;
  quantityReason?: string;
  available?: boolean;
}
export function ProductTile({
  name,
  unit,
  image,
  href,
  onOpen,
  cart,
  rating,
  action,
  purchaseAction,
  priceLabel,
  stock,
  readOnly,
  variants,
  badges = [],
  favoriteLabel,
  promotion,
  unknown,
  error,
  context = "В корзине",
  quantityKey,
  quantityReason,
  available,
  ...price
}: ProductTileProps) {
  const unavailable = available === false || (available === undefined && cart.max <= 0);
  const remaining = stock != null && stock > 0 && stock <= 5 ? `Осталось ${stock}` : "";
  const stockReason = readOnly
    ? remaining
    : quantityReason ||
      (cart.value > 0 && cart.value >= cart.max ? (cart.max >= 999 ? "Не больше 999 шт." : "Больше нет") : remaining);
  const discounted = price.oldMinor !== undefined && price.oldMinor > price.amountMinor;
  const labels = [
    discounted ? `−${Math.round((1 - price.amountMinor / (price.oldMinor ?? price.amountMinor)) * 100)}%` : null,
    promotion,
    ...badges,
    favoriteLabel,
  ]
    .filter((v, i, a) => v && a.indexOf(v) === i)
    .slice(0, 1) as string[];
  const open = (e: React.MouseEvent) => {
    if (onOpen) {
      e.preventDefault();
      onOpen();
    }
  };
  return (
    <article data-product-name={name} className="t145-tile">
      <div className="t145-photo">
        <a href={href} onClick={open} aria-label={name} className={unavailable ? "t145-faded" : ""}>
          <ProductImage
            image={image}
            alt={name}
            shape="square"
            fit="cover"
            className="w-full"
            sizes="(max-width:480px) calc((100vw - 36px)/2), 222px"
          />
        </a>
        <div className="t145-badges">
          {labels.map((label) => (
            <span key={label}>
              {label === "Любимый" && <RatingStar size={12} />} {label}
            </span>
          ))}
        </div>
        {action && <div className="t145-heart">{action}</div>}
        {rating && (
          <span className="t145-rating">
            <RatingStar size={14} filled />
            {rating}
          </span>
        )}
        {!readOnly && purchaseAction && <div className="absolute bottom-3 right-3">{purchaseAction}</div>}
        {!readOnly &&
          !purchaseAction &&
          (!unavailable || cart.value > 0 || !!cart.onChooseVariant) &&
          (unknown ? (
            <span className="t145-unknown" role="status" aria-label="Количество ещё загружается">
              …
            </span>
          ) : (
            <TileCounter
              key={quantityKey}
              value={cart.value}
              max={cart.max}
              min={cart.min ?? 0}
              onChange={cart.onChange}
              onChooseVariant={cart.onChooseVariant}
              chooseVariantLabel={`Выбрать фасовку: ${name}`}
              disabled={cart.disabled}
              pending={cart.loading}
              error={error}
              name={`${name}, ${unit}`}
              context={context}
            />
          ))}
      </div>
      <div className="t145-copy">
        {priceLabel ? (
          <div className="t145-price">{priceLabel}</div>
        ) : unavailable ? (
          <div className="t145-unavailable">Нет в наличии</div>
        ) : (
          <div className="t145-price">
            <Price {...price} compact />
          </div>
        )}
        <a href={href} onClick={open} className="t145-name">
          {name}
        </a>
        <div className="t145-meta">
          {variants ? (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.focus({ preventScroll: true });
                variants.open();
              }}
              title={`${unit} · ${variants.label} ›`}
              aria-label={`${unit} · ${variants.label} ›`}
            >
              {unit && (
                <span className="t145-variant-name">
                  {unit} ·{"\u00a0"}
                </span>
              )}
              <span className="t145-variant-count">{variants.label} ›</span>
            </button>
          ) : (
            <span title={unit}>{unit || "\u00a0"}</span>
          )}
          {!variants && stockReason && <span className="t145-stock">{stockReason}</span>}
        </div>
      </div>
    </article>
  );
}
