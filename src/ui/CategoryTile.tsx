import { ShoppingBasket } from "lucide-react";
import { useState } from "react";
import { CategoryPhoto } from "./CategoryPhoto";
import { imageSource, type ProductImageValue } from "./product-image";

/** Единая карточка категории: квадратное фото, под ним название до двух строк. */
export function CategoryTile({ name, image, href }: { name: string; image?: ProductImageValue; href?: string }) {
  const Tile = href ? "a" : "div";
  const source = imageSource(image);
  const [failed, setFailed] = useState<string>();
  return (
    <Tile href={href} data-category-card className="flex min-w-0 flex-col gap-1.5">
      <span
        aria-hidden
        className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-md bg-card"
      >
        {source.src && source.src !== failed ? (
          <span className="absolute inset-1.5">
            <CategoryPhoto source={source} onError={() => setFailed(source.src)} />
          </span>
        ) : (
          <span className="flex size-3/5 items-center justify-center rounded-pill bg-primary-soft text-primary-text">
            <ShoppingBasket size={28} />
          </span>
        )}
      </span>
      <span className="line-clamp-2 hyphens-auto wrap-anywhere text-small font-semibold">{name}</span>
    </Tile>
  );
}
