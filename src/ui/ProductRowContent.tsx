import { X } from "lucide-react";
import { IconButton } from "./IconButton";
import { Price } from "./Price";
import { ProductImage } from "./ProductImage";
import type { ProductRowProps } from "./ProductRow";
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
  onRemove,
  onOpen,
  note,
  priceReason,
  unavailable,
  disabled,
  removeDisabled,
  ...price
}: ProductRowProps) {
  const editable = variant === "cart" || (variant === "change" && !!onChange);
  const photo = (
    <ProductImage
      image={image}
      alt={onOpen && variant !== "seller" && !unavailable ? "" : name}
      sizes="80px"
      className={`w-20 shrink-0 ${unavailable ? "opacity-50" : ""}`}
    />
  );
  return (
    <div data-product-name={name} className={variant === "cart" ? "contents" : "relative flex gap-3"}>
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
            {variant === "change" && onRemove && (
              <IconButton aria-label={`Удалить ${name}`} onClick={onRemove} disabled={removeDisabled}>
                <X size={20} />
              </IconButton>
            )}
          </div>
        )}
        {(!!unit || (variant !== "cart" && variant !== "seller")) && (
          <p className="text-meta text-muted-foreground">
            {editable || variant === "seller" ? unit : [unit.trim(), `${quantity} шт.`].filter(Boolean).join(" · ")}
          </p>
        )}
        {variant === "change" && previous && <del className="block text-small text-subtle-foreground">{previous}</del>}
        <div
          className={variant === "cart" ? "c34-product-bottom" : "flex flex-wrap items-center justify-between gap-2"}
        >
          {editable && onChange && (
            <Stepper
              removeLabel={`Удалить ${name}`}
              value={quantity}
              min={minQuantity}
              max={max}
              onChange={onChange}
              disabled={unavailable ? removeDisabled : disabled}
            />
          )}
          {editable ? (
            <span className={`ml-auto flex flex-col items-end ${unavailable ? "text-muted-foreground" : ""}`}>
              {previous && price.oldMinor === undefined && (
                <del className="whitespace-nowrap text-small text-subtle-foreground">{previous}</del>
              )}
              <Price {...price} size={variant === "cart" ? "label" : "title-3"} />
            </span>
          ) : (
            <Price {...price} size="title-3" />
          )}
        </div>
        {editable && quantity >= max && !note && (
          <p className="text-small text-muted-foreground">
            {unavailable ? "Нет в наличии" : max >= 999 ? "Не больше 999 шт." : "Больше нет"}
          </p>
        )}
        {rating && <div className="relative z-10">{rating}</div>}
        {priceReason && <p className="favorite-muted">{priceReason}</p>}
        {note && <p className="text-small text-status-warning-foreground">{note}</p>}
      </div>
    </div>
  );
}
