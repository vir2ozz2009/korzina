import { ProductImage } from "./ProductImage";
import type { ProductImageValue } from "./product-image";

// The home rail keeps its accepted white tile; the catalog has its own round brand cards.
export function BrandTile({ name, image, href }: { name: string; image: ProductImageValue | null; href?: string }) {
  const Tile = href ? "a" : "div";
  return (
    <Tile
      href={href}
      className="flex h-28 w-32 shrink-0 flex-col items-center justify-center gap-2 rounded-lg bg-card p-3"
    >
      <ProductImage
        image={image}
        alt=""
        fit="contain"
        className="h-11 w-full"
        fallback={
          <span className="flex h-11 items-center text-title-2 text-muted-foreground">{Array.from(name)[0]}</span>
        }
      />
      <span className="text-center text-small font-medium">{name}</span>
    </Tile>
  );
}
