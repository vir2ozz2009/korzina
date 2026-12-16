import type { CatalogImage } from "../../../src/shared/contracts/catalog";
import { documentImage } from "./images";
import { mediaJsonSql } from "./queries";

export type PhotoSource = { storage: DurableObjectStorage; shop: { id: string }; media: { MEDIA_PUBLIC_URL: string } };
type Line = { productId: string; variantId?: string; image?: CatalogImage | null };

type PhotoRecord = { productId: string; variantId?: string; photo: string | null };
// Embed in existing reads to keep one bounded SQL round trip for order cards.
export function currentPhotosSql(lines: string) {
  return `(SELECT json_group_array(json_object('productId',p.id,'variantId',j.value->>'variantId','photo',
    (SELECT ${mediaJsonSql} FROM product_photos pp JOIN media m ON m.id=pp.media_id
      WHERE pp.product_id=p.id AND m.purpose='product' AND m.ready=1 AND m.status='attached'
      ORDER BY (pp.media_id=v.photo_id) DESC,pp.position LIMIT 1)))
    FROM json_each(${lines}) j JOIN products p ON p.id=j.value->>'productId'
    LEFT JOIN variants v ON v.id=j.value->>'variantId' AND v.product_id=p.id AND v.visible=1
    WHERE p.visible=1 AND p.published=1)`;
}
export const orderPhotoLinesSql = `(SELECT json_group_array(json(value)) FROM (
  SELECT value FROM json_each(orders.snapshot,'$.lines')
  UNION ALL SELECT value->>'before' FROM json_each(orders.fulfillment_state,'$.composition.lines') WHERE value->>'before' IS NOT NULL
  UNION ALL SELECT value->>'after' FROM json_each(orders.fulfillment_state,'$.composition.lines') WHERE value->>'after' IS NOT NULL))`;

// Only presentation changes. Never persist these photos into a price/order snapshot.
// Missing or hidden products retain their historical image, without exposing new media.
export function currentProductPhotos<T extends Line>(source: PhotoSource, lines: T[], records?: string): T[] {
  if (!lines.length) return lines;
  const rows = records
    ? (JSON.parse(records) as PhotoRecord[])
    : source.storage.sql
        .exec<{ photos: string }>(`SELECT ${currentPhotosSql("?")} AS photos`, JSON.stringify(lines))
        .one().photos;
  const current: PhotoRecord[] = typeof rows === "string" ? JSON.parse(rows) : rows;
  const photos = new Map(
    current.map((row) => [
      JSON.stringify([row.productId, row.variantId ?? undefined]),
      documentImage(row.photo, source.shop.id, source.media.MEDIA_PUBLIC_URL),
    ]),
  );
  return lines.map((line) => {
    const key = JSON.stringify([line.productId, line.variantId]);
    return photos.has(key) ? { ...line, image: photos.get(key) ?? null } : line;
  });
}

export function presentOrderPhotos<
  T extends { lines: Line[]; composition?: { lines: { before?: Line | null; after?: Line | null }[] } },
>(source: PhotoSource, order: T, records?: string): T {
  const changes = order.composition?.lines ?? [];
  const all = [
    ...order.lines,
    ...changes.flatMap((line) => [line.before, line.after].filter((item): item is Line => !!item)),
  ];
  const photos = currentProductPhotos(source, all, records);
  let index = order.lines.length;
  return {
    ...order,
    lines: photos.slice(0, index),
    ...(order.composition && {
      composition: {
        ...order.composition,
        lines: changes.map((line) => ({
          ...line,
          ...(line.before && { before: photos[index++] }),
          ...(line.after && { after: photos[index++] }),
        })),
      },
    }),
  };
}
