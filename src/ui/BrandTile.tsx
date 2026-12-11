import type { ProductImageValue } from "./product-image";
import { SectionPhoto } from "./SectionPhoto";
export function BrandTile({ name, image, href }: { name: string; image: ProductImageValue | null; href?: string }) {
  const Tile = href ? "a" : "div";
  return (
    <Tile href={href} className="is-brand r2-section-tile w-18 shrink-0">
      <SectionPhoto image={image} brand />
      <span>{name}</span>
    </Tile>
  );
}
