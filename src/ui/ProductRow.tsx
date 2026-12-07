import { X } from "lucide-react";
import type { ReactNode } from "react";
import { IconButton } from "./IconButton";
import { Price, type PriceProps } from "./Price";
import { ProductImage } from "./ProductImage";
import { imageSource, type ProductImageValue } from "./product-image";
import { Stepper } from "./Stepper";
export interface ProductRowProps extends PriceProps {
  name: string;
  unit: string;
  image?: ProductImageValue;
  quantity: number;
  max?: number;
  minQuantity?: number;
  variant?: "cart" | "order" | "change" | "seller";
  rating?: ReactNode;
  previous?: string;
  onChange?: (value: number) => void;
  onRemove?: () => void;
  onOpen?: () => void;
  priceReason?: string;
  note?: string;
  unavailable?: boolean;
  disabled?: boolean;
  removeDisabled?: boolean;
}
export function ProductRow({
  name,
  unit,
  image,
  quantity,
  max = quantity,
  minQuantity = 1,
  variant = "order",
  rating,
  previous,
  onChange,
  onRemove,
  onOpen,
  note,
  priceReason,
  unavailable,
  disabled,
  removeDisabled,
  ...price
}: ProductRowProps) {
  const photo = (
    <ProductImage
      {...imageSource(image)}
      alt={onOpen && variant !== "seller" && !unavailable ? "" : name}
      sizes="80px"
      className={`w-20 shrink-0 ${unavailable ? "opacity-50" : ""}`}
    />
  );
  return (
    <div className="relative flex gap-3">
      {variant === "seller" && onOpen && (
        <button type="button" className="absolute inset-0 rounded-md" aria-label={name} onClick={onOpen} />
      )}
      {onOpen && variant !== "seller" && !unavailable ? (
        <button type="button" aria-label={name} className="self-start rounded-md" onClick={onOpen}>
          {photo}
        </button>
      ) : (
        photo
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-1">
          {onOpen && variant !== "seller" && !unavailable ? (
            <button type="button" onClick={onOpen} className="text-left text-label">
              {name}
            </button>
          ) : (
            <p className={`text-label ${unavailable ? "text-muted-foreground" : ""}`}>{name}</p>
          )}
          {variant === "cart" && (
            <IconButton aria-label={`Удалить ${name}`} onClick={onRemove} disabled={removeDisabled}>
              <X size={20} />
            </IconButton>
          )}
        </div>
        <p className="text-meta text-muted-foreground">
          {unit}
          {variant !== "cart" && variant !== "seller" && ` · ${quantity} шт.`}
        </p>
        {variant === "change" && previous && <del className="block text-small text-subtle-foreground">{previous}</del>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {variant === "cart" && !unavailable && onChange && (
            <Stepper value={quantity} min={minQuantity} max={max} onChange={onChange} disabled={disabled} />
          )}
          {variant === "cart" ? (
            <span className={`ml-auto flex flex-col items-end ${unavailable ? "text-muted-foreground" : ""}`}>
              {previous && price.oldMinor === undefined && (
                <del className="whitespace-nowrap text-small text-subtle-foreground">{previous}</del>
              )}
              <Price {...price} size="title-3" />
            </span>
          ) : (
            <Price {...price} size="title-3" />
          )}
        </div>
        {rating && <div className="relative z-10">{rating}</div>}
        {priceReason && <p className="favorite-muted">{priceReason}</p>}
        {note && <p className="text-small text-status-warning-foreground">{note}</p>}
      </div>
    </div>
  );
}
