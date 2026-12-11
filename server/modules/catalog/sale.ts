import type { CatalogListInput } from "../../../src/shared/contracts/catalog-list";
import { ApiError } from "../../../src/shared/errors";
import { effectivePrice } from "../promo/cart";
import { offerCursor, offerOffset, offerVersion } from "./offer-version";
import { selectionConditions } from "./selection";
import { readDocument, readLive } from "./service";
export function saleSelection(
  storage: DurableObjectStorage,
  input: CatalogListInput,
  promotions: boolean,
  now = Date.now(),
) {
  const version = offerVersion(storage, now);
  const filter = JSON.stringify([
    version.version,
    input.sort,
    input.min,
    input.max,
    input.brands,
    input.cat,
    input.inStock,
  ]);
  const offset = offerOffset(input.cursor, filter);
  const price = effectivePrice("v.", promotions, now);
  const { clauses, params } = selectionConditions({ ...input, scope: "all", min: undefined, max: undefined });
  clauses.push(`v.visible=1 AND v.product_available=1 AND ${price.old}>${price.price}`);
  const hide = storage.sql
    .exec<{ hide: number }>("SELECT hide_out_of_stock AS hide FROM catalog_state WHERE id=1")
    .one().hide;
  if (hide || input.inStock)
    clauses.push("NOT v.product_paused AND v.sale_pause IS NULL AND (v.stock IS NULL OR v.stock>0)");
  const range: string[] = [];
  const bounds: SqlStorageValue[] = [];
  if (input.min !== undefined) {
    range.push(`${price.price}>=?`);
    bounds.push(input.min);
  }
  if (input.max !== undefined) {
    range.push(`${price.price}<=?`);
    bounds.push(input.max);
  }
  const cte = `WITH ranked AS (SELECT p.id,p.name,p.storefront_position,v.id AS variantId,${price.price} AS priceMinor,${price.old} AS oldPriceMinor,
    row_number() OVER(PARTITION BY p.id ORDER BY (1.0*(${price.old}-${price.price})/${price.old}) DESC,v.id) AS rank
    FROM products p JOIN variants v ON v.product_id=p.id WHERE ${clauses.join(" AND ")} ${range.length ? `AND ${range.join(" AND ")}` : ""}), selected AS (SELECT * FROM ranked WHERE rank=1)`;
  const count = storage.sql
    .exec<{ count: number }>(`${cte} SELECT count(*) AS count FROM selected`, ...params, ...bounds)
    .one().count;
  const sort =
    input.sort === "price-asc"
      ? "priceMinor,id"
      : input.sort === "price-desc"
        ? "priceMinor DESC,id"
        : input.sort === "name"
          ? "name COLLATE NOCASE,id"
          : "(1.0*(oldPriceMinor-priceMinor)/oldPriceMinor) DESC,id";
  const rows = storage.sql
    .exec<{ id: string; variantId: string; priceMinor: number; oldPriceMinor: number }>(
      `${cte} SELECT * FROM selected ORDER BY ${sort} LIMIT 16 OFFSET ?`,
      ...params,
      ...bounds,
      offset,
    )
    .toArray();
  return {
    ...version,
    rows,
    count,
    next: offset + rows.length < count ? offerCursor(offset + rows.length, filter) : null,
  };
}
export function readSales(storage: DurableObjectStorage, input: CatalogListInput, shopId: string, promotions: boolean) {
  const selection = saleSelection(storage, input, promotions);
  const data = readDocument(
    storage,
    { limit: 16, productIds: selection.rows.map((r) => r.id).join(",") || "," },
    shopId,
  );
  const byId = new Map(data.items.map((item) => [item.id, item]));
  const items = selection.rows.flatMap((row) => {
    const item = byId.get(row.id);
    return item ? [item] : [];
  });
  const offers = readLive(
    storage,
    items.flatMap((item) => item.variants.map((v) => v.id)),
    false,
    promotions,
  );
  for (const row of selection.rows) {
    const live = offers.items.find((o) => o.id === row.variantId);
    if (live?.priceMinor !== row.priceMinor || live.oldPriceMinor !== row.oldPriceMinor)
      throw new ApiError("VERSION_CONFLICT", "Условия изменились. Обновите список.");
  }
  return {
    ...data,
    items,
    offers,
    count: selection.count,
    next: selection.next,
    preferred: Object.fromEntries(selection.rows.map((r) => [r.id, r.variantId])),
    suggestion: null,
    version: selection.version,
    validUntil: selection.validUntil,
  };
}
