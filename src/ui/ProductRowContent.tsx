import { Price } from "./Price";
import { ProductImage } from "./ProductImage";
import type { ProductRowProps } from "./ProductRow";
import { imageSource } from "./product-image";
import { Stepper } from "./Stepper";
export function ProductRowContent({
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
  onRemove: _onRemove,
  onOpen,
  note,
  priceReason,
  unavailable,
  disabled,
  removeDisabled: _removeDisabled,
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
    <div className={variant === "cart" ? "contents" : "relative flex gap-3"}>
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
      <div className={variant === "cart" ? "c34-product-copy" : "min-w-0 flex-1 space-y-1"}>
        {variant === "cart" ? (
          <button type="button" onClick={onOpen} className="text-label text-left">
            {name}
          </button>
        ) : (
          <div className="flex items-start justify-between gap-1">
            {onOpen && variant !== "seller" && !unavailable ? (
              <button type="button" onClick={onOpen} className="text-left text-label">
                {name}
              </button>
            ) : (
              <p className={`text-label ${unavailable ? "text-muted-foreground" : ""}`}>{name}</p>
            )}
          </div>
        )}
        {(!!unit || (variant !== "cart" && variant !== "seller")) && (
          <p className="text-meta text-muted-foreground">
            {variant === "cart" || variant === "seller"
              ? unit
              : [unit.trim(), `${quantity} шт.`].filter(Boolean).join(" · ")}
          </p>
        )}
        {variant === "change" && previous && <del className="block text-small text-subtle-foreground">{previous}</del>}
        <div
          className={variant === "cart" ? "c34-product-bottom" : "flex flex-wrap items-center justify-between gap-2"}
        >
          {variant === "cart" && onChange && (
            <Stepper
              removeLabel={`Удалить ${name}`}
              value={quantity}
              min={minQuantity}
              max={max}
              onChange={onChange}
              disabled={unavailable ? _removeDisabled : disabled}
            />
          )}
          {variant === "cart" ? (
            <span className={`ml-auto flex flex-col items-end ${unavailable ? "text-muted-foreground" : ""}`}>
              {previous && price.oldMinor === undefined && (
                <del className="whitespace-nowrap text-small text-subtle-foreground">{previous}</del>
              )}
              <Price {...price} size="label" />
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
