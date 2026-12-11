import { ImageOff, LayoutGrid } from "lucide-react";
import { Img } from "./Img";
import { imageSource, type ProductImageValue } from "./product-image";

export function SectionPhoto({
  image,
  brand = false,
  all = false,
}: {
  image: ProductImageValue | null;
  brand?: boolean;
  all?: boolean;
}) {
  return (
    <span className="r2-section-photo">
      <Img
        {...imageSource(image)}
        alt=""
        className="size-full"
        imageClassName={brand ? "object-contain size-full" : "object-cover size-full"}
        fallback={all ? <LayoutGrid size={40} /> : <ImageOff size={32} />}
      />
    </span>
  );
}
