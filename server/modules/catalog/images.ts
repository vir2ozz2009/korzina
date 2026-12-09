import type { CatalogImage } from "../../../src/shared/contracts/catalog";
import type { CropPosition, PhotoMetadata } from "../../../src/shared/contracts/media";
import { mediaWidths } from "../../../src/shared/contracts/media";
import demoImages from "../../../src/shared/demo-images.json";

type ImageMetadata = PhotoMetadata & { cropPosition?: CropPosition };
const demoImageMap = new Map(Object.entries(demoImages));

export function catalogImage(
  id: string | null,
  shopId: string,
  origin: string,
  metadata: ImageMetadata = {},
): CatalogImage | null {
  if (!id) return null;
  const demo = demoImageMap.get(id);
  if (demo) return metadata.cropPosition ? { ...demo, cropPosition: metadata.cropPosition } : demo;
  const prefix = `${origin}/${shopId}/${id}/original`;
  return {
    ...metadata,
    src: `${prefix}-800.webp`,
    srcSet: mediaWidths.map((width) => `${prefix}-${width}.webp ${width}w`).join(", "),
    original: { src: `${prefix}.webp` },
  };
}

export function documentImage(value: string | null, shopId: string, origin = "") {
  if (!value) return null;
  const { id, ...metadata } = JSON.parse(value) as ImageMetadata & { id: string };
  return catalogImage(
    id,
    shopId,
    origin,
    Object.fromEntries(Object.entries(metadata).filter(([, value]) => value !== null)),
  );
}
