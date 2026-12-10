import { ChevronRight } from "lucide-react";
import type { FavoriteProductItem } from "../../../shared/contracts/favorite-product";
import { Price } from "../../../ui/Price";
import { Photo } from "./Conditions";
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
    <button
      type="button"
      className="w-full rounded-xl bg-card p-3 text-left"
      onClick={(e) => {
        choose(v.id, e.currentTarget);
      }}
    >
      <div className="favorite-product-row">
        <Photo image={p.image} name={p.name} />
        <div>
          <h3>{p.name}</h3>
          <p className="favorite-muted">{[v.name.trim(), "пример цены"].filter(Boolean).join(" · ")}</p>
          <Price amountMinor={v.expectedMinor} oldMinor={v.baseMinor} currency={currency} size="title-3" />
          <p className="favorite-muted">{v.available ? "В наличии" : "Временно нет в наличии · выбрать можно"}</p>
        </div>
        <ChevronRight size={18} />
      </div>
    </button>
  );
}
