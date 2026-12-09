import { type ReactNode, useLayoutEffect, useRef } from "react";
import type { AddToCartProps } from "./AddToCart";
import { Price, type PriceProps } from "./Price";
import { ProductImage } from "./ProductImage";
import { imageSource, type ProductImageValue } from "./product-image";
import { RatingStar } from "./RatingStar";
import { TileCounter } from "./TileCounter";
export interface ProductTileProps extends PriceProps {
  name: string;
  unit: string;
  image?: ProductImageValue;
  href: string;
  onOpen?: () => void;
  cart: AddToCartProps;
  rating?: string;
  action?: ReactNode;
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
  ...price
}: ProductTileProps) {
  const meta = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const element = meta.current;
    if (!element) return;
    element.title = `${unit} · ${variants?.label} ›`;
    const measure = () => {
      element.style.fontSize = "";
      if (element.scrollWidth > element.clientWidth)
        element.style.fontSize = `${(12 * element.clientWidth) / element.scrollWidth}px`;
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [unit, variants?.label]);
  const unavailable = cart.max <= 0;
  const discounted = price.oldMinor !== undefined && price.oldMinor > price.amountMinor;
  const labels = [
    discounted ? `−${Math.round((1 - price.amountMinor / (price.oldMinor ?? price.amountMinor)) * 100)}%` : null,
    ...badges,
    promotion,
    favoriteLabel,
  ]
    .filter((v, i, a) => v && a.indexOf(v) === i)
    .slice(0, 2) as string[];
  const open = (e: React.MouseEvent) => {
    if (onOpen) {
      e.preventDefault();
      onOpen();
    }
  };
  return (
    <article className="t145-tile">
      <div className="t145-photo">
        <a href={href} onClick={open} aria-label={name} className={unavailable ? "t145-faded" : ""}>
          <ProductImage
            {...imageSource(image)}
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
        {!readOnly &&
          !unavailable &&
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
              disabled={cart.disabled}
              pending={cart.loading}
              error={error}
              name={`${name}, ${unit}`}
              context={context}
            />
          ))}
      </div>
      <div className="t145-copy">
        {unavailable ? (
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
            <button type="button" ref={meta} onClick={variants.open} title={`${unit} · ${variants.label}`}>
              {unit} · {variants.label} ›
            </button>
          ) : (
            <span title={unit}>{unit || "\u00a0"}</span>
          )}
          {!variants && stock != null && stock > 0 && stock <= 5 && (
            <span className="t145-stock">Осталось {stock}</span>
          )}
        </div>
      </div>
    </article>
  );
}
