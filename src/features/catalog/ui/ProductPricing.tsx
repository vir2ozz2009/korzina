import type { catalogProductContract } from "../../../shared/contracts/catalog";
import { formatMinor } from "../../../shared/money";
import { Price } from "../../../ui/Price";
import type { favoriteOffer } from "../../favorite-product";

type Product = ReturnType<typeof catalogProductContract.parse>;
export function ProductPricing({
  data,
  variant,
  value,
  favorite,
}: {
  data: Product;
  variant: Product["variants"][number];
  value: number;
  favorite: ReturnType<typeof favoriteOffer>;
}) {
  return (
    <div className="b2-product-pricing">
      <div className={`b2-price-line ${!variant.available && !value ? "b2-unavailable-price" : ""}`}>
        {data.madeToOrder ? (
          <span className="text-display">
            {data.variants.some((item) => item.guideMinor != null)
              ? `от ${formatMinor(Math.min(...data.variants.flatMap((item) => (item.guideMinor == null ? [] : [item.guideMinor]))), data.currency)}`
              : "Цена по договорённости"}
          </span>
        ) : (
          <Price
            currency={data.currency}
            amountMinor={variant.priceMinor}
            oldMinor={variant.oldPriceMinor ?? undefined}
            {...favorite.price}
            size="display"
          />
        )}
        <span className="b2-unit">{data.madeToOrder ? "На заказ" : `· ${variant.name}`}</span>
      </div>
      {!data.madeToOrder && !variant.available && !value && <p className="b2-unavailable">Нет в наличии</p>}
    </div>
  );
}
