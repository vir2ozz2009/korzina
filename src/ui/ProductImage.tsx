import type { CSSProperties, ReactNode } from "react";
import { Img } from "./Img";
import { imagePosition, imageSource, type ProductImageValue } from "./product-image";

export interface ProductImageProps {
  image: ProductImageValue | null;
  alt: string;
  sizes?: string;
  shape?: "square" | "tile";
  radius?: "md" | "xl";
  className?: string;
  fallback?: ReactNode;
  fit?: "contain" | "cover";
  priority?: boolean;
}
export function ProductImage({
  image,
  alt,
  sizes,
  shape = "square",
  radius = "md",
  className = "",
  fallback,
  fit = "cover",
  priority,
}: ProductImageProps) {
  const { src, srcSet, edgeColor, cropPosition } = imageSource(image);
  const photoStyle = {
    "--photo-edge": fit === "contain" ? edgeColor : undefined,
    "--photo-position": imagePosition(cropPosition),
  } as CSSProperties;
  return (
    <span
      data-product-photo
      data-photo-source={src || undefined}
      style={photoStyle}
      className={`relative flex self-start items-center justify-center overflow-hidden bg-[var(--photo-edge,var(--card))] ${shape === "tile" ? "aspect-[179/142]" : "aspect-square"} ${radius === "xl" ? "rounded-xl" : "rounded-md"} ${className}`}
    >
      <Img
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        alt={alt}
        fallback={fallback}
        priority={priority}
        className={`absolute inset-0 size-full ${fit === "cover" ? "[&_img]:size-full" : ""}`}
        imageClassName={
          fit === "cover"
            ? "size-full object-cover [object-position:var(--photo-position)]"
            : "object-contain object-center [mask-image:var(--product-mask)] [mask-composite:intersect] [mask-repeat:no-repeat]"
        }
      />
    </span>
  );
}
