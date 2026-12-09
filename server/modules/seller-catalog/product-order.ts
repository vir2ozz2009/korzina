import type { SellerProductOrderInput } from "../../../src/shared/contracts/seller-product-order";
import { ApiError } from "../../../src/shared/errors";
import { catalogVersion } from "./products-read";

type Place = { id: string; position: number };
export function reorderProducts(storage: DurableObjectStorage, input: SellerProductOrderInput) {
  const { action } = input;
  const ids = action.kind === "first" ? action.ids : [action.id, ...(action.beforeId ? [action.beforeId] : [])];
  if (action.kind === "move" && action.id === action.beforeId)
    throw new ApiError("VALIDATION", "Выберите другое место товара");
  const rows = storage.sql
    .exec<Place>(
      `SELECT id,storefront_position AS position FROM products
     WHERE id IN (SELECT value FROM json_each(?)) ORDER BY storefront_position,id`,
      JSON.stringify(ids),
    )
    .toArray();
  if (input.expectedRevision !== catalogVersion(storage))
    throw new ApiError("VERSION_CONFLICT", "Порядок изменился, проверьте", { existingIds: rows.map((row) => row.id) });
  if (rows.length !== ids.length) throw new ApiError("VALIDATION", "Товар недоступен");
  let changed = false;
  if (action.kind === "first") {
    const prefix = storage.sql
      .exec<{ id: string }>("SELECT id FROM products ORDER BY storefront_position,id LIMIT ?", rows.length)
      .toArray();
    if (prefix.some((row, index) => row.id !== rows[index].id)) {
      const min = storage.sql
        .exec<{ place: number }>("SELECT min(storefront_position) AS place FROM products")
        .one().place;
      storage.sql.exec(
        `UPDATE products SET storefront_position=? +
        (SELECT CAST(key AS INTEGER) FROM json_each(?) WHERE value=products.id)
        WHERE id IN (SELECT value FROM json_each(?))`,
        min - rows.length,
        JSON.stringify(rows.map((row) => row.id)),
        JSON.stringify(ids),
      );
      changed = true;
    }
  } else {
    const from = rows.find((row) => row.id === action.id)?.position;
    if (from === undefined) throw new ApiError("VALIDATION", "Товар недоступен");
    const before = rows.find((row) => row.id === action.beforeId)?.position;
    const next =
      storage.sql
        .exec<{ id: string }>(
          "SELECT id FROM products WHERE storefront_position>? ORDER BY storefront_position,id LIMIT 1",
          from,
        )
        .toArray()[0]?.id ?? null;
    if (next !== action.beforeId) {
      if (before === undefined) {
        storage.sql.exec(
          "UPDATE products SET storefront_position=(SELECT max(storefront_position)+1 FROM products) WHERE id=?",
          action.id,
        );
      } else {
        const forward = from < before;
        storage.sql.exec(
          `UPDATE products SET storefront_position=storefront_position ${forward ? "-" : "+"} 1
          WHERE id<>? AND storefront_position>=? AND storefront_position<?`,
          action.id,
          forward ? from : before,
          forward ? before : from,
        );
        storage.sql.exec(
          "UPDATE products SET storefront_position=? WHERE id=?",
          forward ? before - 1 : before,
          action.id,
        );
      }
      changed = true;
    }
  }
  if (changed)
    storage.sql.exec("UPDATE catalog_state SET version=version+1,selection_version=selection_version+1 WHERE id=1");
  return {
    revision: catalogVersion(storage),
    applied: action.kind === "first" ? rows.map((row) => row.id) : [action.id],
  };
}
