import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { packCount } from "../../../../shared/catalog/offer";
import type { SellerProductRow } from "../../../../shared/contracts/seller-catalog";
import { formatMinor } from "../../../../shared/money";
import { ratingNumber } from "../../../../shared/rating";
import { ProductImage } from "../../../../ui/ProductImage";
import { ProductListText } from "../../../../ui/ProductListText";
import { RatingStar } from "../../../../ui/RatingStar";
import { StatusPill } from "../../../../ui/StatusPill";

export function productCopy(row: SellerProductRow, currency: string) {
  return {
    name: row.name,
    unit: row.variantCount > 1 ? packCount(row.variantCount) : (row.unit ?? ""),
    price: `${row.variantCount > 1 ? "от " : ""}${formatMinor(row.priceMinor ?? 0, currency)}`,
  };
}
export function CatalogProductRow({
  row,
  currency,
  canWrite,
  onOpen,
  onReviews,
  selecting,
  selected,
  onSelect,
  actions,
}: {
  row: SellerProductRow;
  currency: string;
  canWrite: boolean;
  onOpen: () => void;
  onReviews: () => void;
  selecting: boolean;
  selected: boolean;
  onSelect: () => void;
  actions: ReactNode;
}) {
  const rating =
    canWrite && row.rating?.enabled && row.rating.count > 0 && row.rating.average !== null ? (
      <>
        <RatingStar filled size={16} />
        {ratingNumber(row.rating.average)} · {row.rating.count}
      </>
    ) : null;
  const marks = (
    <div className="product-marks">
      {row.status === "hidden" ? (
        <StatusPill>Скрыт</StatusPill>
      ) : row.status === "unavailable" ? (
        <StatusPill tone="warning">Нет в наличии</StatusPill>
      ) : row.stock !== null && row.stock > 0 && row.stock <= 5 ? (
        <StatusPill tone="warning">осталось {row.stock}</StatusPill>
      ) : null}
      {rating &&
        (selecting ? (
          <span className="rating">{rating}</span>
        ) : (
          <button type="button" className="rating" aria-label={`Отзывы о товаре: ${row.name}`} onClick={onReviews}>
            {rating}
          </button>
        ))}
    </div>
  );
  const photo = <ProductImage image={row.image} alt="" className="row-photo" sizes="64px" />;
  const className = `product-row ${row.status !== "selling" ? "muted-product" : ""} ${selecting ? "selectable" : ""} ${selecting && selected ? "is-selected" : ""}`;
  const content = (
    <>
      {selecting ? (
        photo
      ) : (
        <button type="button" className="photo-button" aria-label={`Открыть товар: ${row.name}`} onClick={onOpen}>
          {photo}
        </button>
      )}
      <ProductListText {...productCopy(row, currency)} onOpen={selecting ? undefined : onOpen}>
        {marks}
        {!!row.waitingCount && <span className="text-caption text-muted-foreground">Ждут {row.waitingCount}</span>}
      </ProductListText>
      {selecting ? (
        <span className={`selection-circle ${selected ? "checked" : ""}`} aria-hidden>
          {selected && <Check size={16} />}
        </span>
      ) : (
        actions
      )}
    </>
  );
  return selecting ? (
    <label
      data-product-name={row.name}
      data-product-status={row.status}
      className={`${className} has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring`}
    >
      <input
        type="checkbox"
        className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
        checked={selected}
        aria-checked={selected}
        aria-label={`Выбрать товар: ${row.name}`}
        onChange={onSelect}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onSelect();
          }
        }}
      />
      {content}
    </label>
  ) : (
    <div data-product-name={row.name} data-product-status={row.status} className={className}>
      {content}
    </div>
  );
}
