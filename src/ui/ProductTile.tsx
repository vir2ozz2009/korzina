import type { ReactNode } from "react";
import { AddToCart, type AddToCartProps } from "./AddToCart";
import { DiscountBadge } from "./DiscountBadge";
import { Price, type PriceProps } from "./Price";
import { ProductImage } from "./ProductImage";
import { imageSource, type ProductImageValue } from "./product-image";
import { RatingStar } from "./RatingStars";
export interface ProductTileProps extends PriceProps {
  rating?: string;
  readOnly?: boolean;
  favoriteLabel?: string;
  priceReason?: string;
  name: string;
  unit: string;
  image?: ProductImageValue;
  href: string;
  onOpen?: () => void;
  cart: AddToCartProps;
  stock?: number | null;
  action?: ReactNode;
  promotion?: string;
  photoShape?: "square" | "tile";
  variants?: { label: string; open: () => void };
}
export function ProductTile({
  name,
  rating,
  readOnly,
  favoriteLabel,
  priceReason,
  unit,
  image,
  href,
  onOpen,
  cart,
  stock,
  action,
  promotion,
  photoShape = "square",
  variants,
  ...price
}: ProductTileProps) {
  return (
    <article className="relative min-w-0 overflow-hidden rounded-xl bg-card">
      <a
        href={href}
        onClick={(event) => {
          if (onOpen) {
            event.preventDefault();
            onOpen();
          }
        }}
        className={`relative block ${cart.max <= 0 ? "opacity-50" : ""}`}
        aria-label={name}
      >
        <ProductImage
          {...imageSource(image)}
          alt={name}
          shape={photoShape}
          fit="cover"
          sizes="(max-width: 480px) calc((100vw - 32px) / 2), 224px"
          className="w-full"
        />
        <span className="absolute top-2 left-2 flex flex-col items-start gap-1">
          {promotion && (
            <span className="inline-block max-w-28 rounded-pill bg-primary px-2 py-1 text-micro text-primary-foreground">
              {promotion}
            </span>
          )}
          <DiscountBadge {...price} />
        </span>
        {rating && (
          <span className="r143-tile-rating absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-pill bg-card px-2 py-1 text-small font-semibold text-foreground shadow-float">
            <RatingStar size={14} filled />
            {rating}
          </span>
        )}
      </a>
      {action && <div className="absolute right-1 top-1">{action}</div>}
      <div className="space-y-1 p-2.5">
        {favoriteLabel && (
          <span className="favorite-label">
            <RatingStar size={12} />
            {favoriteLabel}
          </span>
        )}
        <a
          href={href}
          onClick={(event) => {
            if (onOpen) {
              event.preventDefault();
              onOpen();
            }
          }}
          className="line-clamp-2 min-h-9 text-caption"
        >
          {name}
        </a>
        <div className="flex min-h-11 flex-wrap items-center gap-x-2">
          {unit && <p className="text-small text-muted-foreground">{unit}</p>}
          {variants && (
            <button type="button" className="min-h-11 text-label text-primary-strong" onClick={variants.open}>
              {variants.label} ›
            </button>
          )}
        </div>
        <div className="flex min-h-7 flex-wrap items-baseline justify-between gap-x-1">
          <Price {...price} />
          {stock !== undefined && stock !== null && stock > 0 && stock <= 5 && (
            <span className="text-micro font-normal text-subtle-foreground">{stock} осталось</span>
          )}
        </div>
        {priceReason && <p className="favorite-muted">{priceReason}</p>}
        {readOnly ? null : cart.max > 0 || cart.value > 0 ? (
          <AddToCart {...cart} />
        ) : (
          <p className="flex min-h-(--control-md) items-center justify-center rounded-pill bg-input text-small text-muted-foreground">
            Нет в наличии
          </p>
        )}
      </div>
    </article>
  );
}
