import { ApiError } from "../../../src/shared/errors";
import { documentImage } from "../catalog/images";
import { materialPhotoJsonSql } from "./photos";
import { buyable } from "./read";
export function materialProducts(storage: DurableObjectStorage, shopId: string, ids: string[], origin: string) {
  if (ids.length > 1000 || ids.some((id) => !id || id.length > 120))
    throw new ApiError("VALIDATION", "Некорректные товары");
  const rows = storage.sql
    .exec<{ id: string; name: string; available: number; photo: string | null }>(
      `SELECT p.id,p.name,CASE WHEN ${buyable} THEN 1 ELSE 0 END AS available,
    (SELECT ${materialPhotoJsonSql} FROM product_photos pp JOIN media m ON m.id=pp.media_id AND m.ready=1 AND m.status='attached' WHERE pp.product_id=p.id ORDER BY pp.position LIMIT 1) AS photo
    FROM products p WHERE p.id IN (SELECT value FROM json_each(?))`,
      JSON.stringify(ids),
    )
    .toArray();
  return rows.map(({ photo, ...row }) => ({
    ...row,
    available: !!row.available,
    photoId: photo ? (JSON.parse(photo) as { id: string }).id : null,
    image: documentImage(photo, shopId, origin),
  }));
}
