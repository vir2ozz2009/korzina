import type { FavoriteProductItem } from "../../../shared/contracts/favorite-product";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Price } from "../../../ui/Price";
import { ProductImage } from "../../../ui/ProductImage";
export function ChoiceRow({
  p,
  currency,
  choose,
}: {
  p: FavoriteProductItem;
  currency: string;
  choose: (id: string, button: HTMLButtonElement) => void;
}) {
  const v = p.variants.find((v) => v.available) ?? p.variants[0];
  if (!v) return null;
  return (
    <Card className="r5-card">
      <div className="product-line">
        <span className="photo-box size-16">
          <ProductImage image={p.image} alt={p.name} sizes="64px" className="size-full" />
        </span>
        <div className="grow">
          <h2>{p.name}</h2>
          <div className="prices">
            <Price amountMinor={v.expectedMinor} oldMinor={v.baseMinor} currency={currency} size="label" />
          </div>
          {!v.available && <p className="muted">нет в наличии</p>}
        </div>
        <Button variant="soft" onClick={(e) => choose(v.id, e.currentTarget)}>
          Выбрать
        </Button>
      </div>
    </Card>
  );
}
