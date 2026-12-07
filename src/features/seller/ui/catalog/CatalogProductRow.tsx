import { ratingNumber } from "../../../../shared/contracts/reviews";
import type { SellerProductRow } from "../../../../shared/contracts/seller-catalog";
import { ProductRow } from "../../../../ui/ProductRow";
import { RatingStar } from "../../../../ui/RatingStars";
import { StatusPill } from "../../../../ui/StatusPill";
export function CatalogProductRow({
  row,
  currency,
  canWrite,
  onOpen,
  onReviews,
}: {
  row: SellerProductRow;
  currency: string;
  canWrite: boolean;
  onOpen: () => void;
  onReviews: () => void;
}) {
  const catalogStatus = { selling: "В продаже", unavailable: "Нет в наличии", hidden: "Скрыт" };
  return (
    <div className="p-4 r143-seller-product">
      <ProductRow
        name={row.name}
        unit={row.unit ?? (row.variantCount > 1 ? `${row.variantCount} фасовок` : "")}
        image={row.image ?? undefined}
        quantity={1}
        variant="seller"
        amountMinor={row.priceMinor ?? 0}
        from={row.variantCount > 1}
        currency={currency}
        onOpen={onOpen}
        rating={
          canWrite && row.rating?.enabled && row.rating.count > 0 && row.rating.average !== null ? (
            <button
              type="button"
              className="r143-seller-product-rating inline-flex min-h-11 items-center gap-1.5 text-label text-primary-strong"
              aria-label={`Отзывы о товаре ${row.name}`}
              onClick={onReviews}
            >
              <RatingStar size={16} filled />
              {ratingNumber(row.rating.average)} · {row.rating.count}
            </button>
          ) : undefined
        }
      />
      <StatusPill tone={row.status === "selling" ? "success" : row.status === "unavailable" ? "warning" : "neutral"}>
        {catalogStatus[row.status]}
      </StatusPill>
    </div>
  );
}
