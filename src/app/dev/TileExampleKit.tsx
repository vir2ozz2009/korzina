import { Heart } from "lucide-react";
import { useState } from "react";
import { Button } from "../../ui/Button";
import { IconButton } from "../../ui/IconButton";
import { ProductTile } from "../../ui/ProductTile";

// The four examples from approved MagicPath revision 481301509485764608.
const base =
  "https://storage.googleapis.com/storage.magicpath.ai/component-assets/481047465320132608/481047465320132609/";
const products = [
  {
    id: "tile-cro",
    name: "Круассан сливочный на закваске с миндальной начинкой",
    unit: "1 шт. · 80 г",
    amountMinor: 36000,
    oldMinor: 45000,
    rating: "4,9",
    badges: ["В наборе"],
    photo: "9efaa4774dc171f6ad41ebbdda56f597d495fee7d085beabeba60008a8e19ca5.webp",
  },
  {
    id: "tile-milk",
    name: "Молоко фермерское",
    unit: "1 л",
    amountMinor: 22000,
    rating: "4,8",
    favoriteLabel: "Любимый",
    photo: "0a7597c47951db7ab59f59f54cdd876dc5918374549ba3958678f6d3343e57e3.webp",
  },
  {
    id: "tile-tomato",
    name: "Томаты на ветке",
    unit: "500 г",
    amountMinor: 45000,
    rating: "4,9",
    from: true,
    photo: "8d7d7d052e65fbc235def080159f03802d1295274677f4010f59aa62689da730.webp",
  },
  {
    id: "tile-berry",
    name: "Голубика свежая",
    unit: "125 г",
    amountMinor: 49000,
    photo: "7c41cf87adac11644dc96264ca2d8bb1b196820236f9943a7fd37ce357833930.webp",
  },
];
export function TileExampleKit({ notify }: { notify: (message: string) => void }) {
  const [favorites, setFavorites] = useState(new Set(["tile-milk"]));
  const [long, setLong] = useState(false);
  const [quantities, setQuantities] = useState<Record<string, number>>({ "tile-milk": 1 });
  return (
    <section aria-label="14.5t · Плитка товара" className="space-y-3">
      <h2 className="text-title-2">14.5t · Плитка товара</h2>
      <Button variant="secondary" onClick={() => setLong((value) => !value)}>
        Длинные тексты и цены
      </Button>
      <div id="t145-canvas-example" className="grid grid-cols-2 gap-3">
        {products.map(({ id, photo, ...product }) => (
          <ProductTile
            key={id}
            {...product}
            unit={long ? "Большая семейная упаковка 1 кг" : product.unit}
            amountMinor={long ? 1250000 : product.amountMinor}
            oldMinor={long ? 1562500 : product.oldMinor}
            from={long || product.from}
            image={base + photo}
            currency="VND"
            href="#product-example"
            stock={long ? 3 : undefined}
            action={
              <IconButton
                aria-label={favorites.has(id) ? "Убрать из избранного" : "Добавить в избранное"}
                aria-pressed={favorites.has(id)}
                onClick={() =>
                  setFavorites((previous) => {
                    const next = new Set(previous);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  })
                }
              >
                <Heart size={22} className={favorites.has(id) ? "fill-primary text-primary" : undefined} />
              </IconButton>
            }
            variants={id === "tile-tomato" ? { label: "2 фасовки", open: () => notify("Выберите фасовку") } : undefined}
            cart={{
              value: quantities[id] ?? 0,
              max: id === "tile-berry" ? 0 : 3,
              onChooseVariant: id === "tile-tomato" ? () => notify("Выберите фасовку") : undefined,
              onChange: (n) => setQuantities((previous) => ({ ...previous, [id]: n })),
            }}
          />
        ))}
      </div>
    </section>
  );
}
