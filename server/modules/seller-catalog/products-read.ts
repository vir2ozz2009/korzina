import type {
  SellerProduct,
  SellerProductQuery,
  SellerProductRow,
  SellerProductStatus,
  SellerVariant,
} from "../../../src/shared/contracts/seller-catalog";
import { ApiError } from "../../../src/shared/errors";
import { documentImage } from "../catalog/images";
import { mediaJsonSql } from "../catalog/queries";
import { uncategorizedId } from "../catalog/sale-pause";
import { ratingFrom } from "../reviews/read";

type Row = Omit<SellerProductRow, "image" | "status" | "rating" | "madeToOrder"> & {
  image: string | null;
  status: SellerProductStatus;
  madeToOrder: number;
  reviewsEnabled: number;
  ratingCount: number;
  ratingSum: number;
};
const statusSql = `CASE WHEN NOT p.visible OR NOT p.published OR NOT p.has_catalog_offer THEN 'hidden'
 WHEN p.available_price IS NULL THEN 'unavailable' ELSE 'selling' END`;
const filters = {
  all: "1",
  out_of_stock: `NOT p.made_to_order AND (p.sale_pause IS NOT NULL OR NOT EXISTS(SELECT 1 FROM variants v
    WHERE v.product_id=p.id AND v.visible=1 AND v.sale_pause IS NULL AND (v.stock>0 OR v.stock IS NULL)))`,
  low_stock: `p.sale_pause IS NULL AND EXISTS(SELECT 1 FROM variants v WHERE v.product_id=p.id AND v.visible=1
    AND v.sale_pause IS NULL AND v.stock BETWEEN 1 AND 5)`,
  hidden: "(NOT p.visible OR NOT p.published OR NOT p.has_catalog_offer)",
  uncategorized: "p.category_id='__uncategorized__'",
};
const summary = `SELECT p.made_to_order AS madeToOrder,
 p.waiting_count AS waitingCount, (SELECT name FROM variants WHERE product_id=p.id ORDER BY position,id LIMIT 1) AS unit, rs.enabled AS reviewsEnabled,coalesce(rt.count,0) AS ratingCount,coalesce(rt.sum,0) AS ratingSum,p.id,p.name,p.revision,p.sale_pause AS salePause,${statusSql} AS status,
  (SELECT min(v.price_minor) FROM variants v WHERE v.product_id=p.id) AS priceMinor,
  (SELECT count(*) FROM variants v WHERE v.product_id=p.id) AS variantCount,
  (SELECT min(v.stock) FROM variants v WHERE v.product_id=p.id AND v.visible=1 AND v.stock>0) AS stock,
  (SELECT ${mediaJsonSql} FROM product_photos pp JOIN media m ON m.id=pp.media_id
    WHERE pp.product_id=p.id AND m.ready=1 AND m.status='attached' ORDER BY pp.position LIMIT 1) AS image
  FROM products p LEFT JOIN review_totals rt ON rt.product_id=p.id CROSS JOIN review_state rs`;

export function sellerCatalogVersion(storage: DurableObjectStorage) {
  return storage.sql
    .exec<{
      version: number;
      ratingRevision: string;
    }>(`SELECT version+seller_stock_version+coalesce((SELECT max(number) FROM orders),0) AS version,
 (SELECT revision||'.'||version FROM review_state WHERE id=1) AS ratingRevision FROM catalog_state WHERE id=1`)
    .one();
}
export function catalogVersion(storage: DurableObjectStorage) {
  return sellerCatalogVersion(storage).version;
}

function fromCursor(encoded: string, scope: string, version: number) {
  let cursor: { id?: unknown; scope?: unknown; version?: unknown };
  try {
    cursor = JSON.parse(decodeURIComponent(atob(encoded)));
  } catch {
    throw new ApiError("VALIDATION", "Некорректная страница товаров");
  }
  if (!cursor || cursor.scope !== scope || typeof cursor.id !== "string")
    throw new ApiError("VALIDATION", "Некорректная страница товаров");
  if (cursor.version !== version) throw new ApiError("VERSION_CONFLICT", "Обновите список товаров");
  return cursor.id;
}

const pageSize = 16;
export function sellerProducts(
  storage: DurableObjectStorage,
  shopId: string,
  input: SellerProductQuery,
  revision: number,
  origin: string,
) {
  const { q = "", filter = "all", category, brand, cursor } = input;
  const tokens =
    q
      .toLocaleLowerCase("ru")
      .replaceAll("ё", "е")
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  const scope = JSON.stringify([shopId, tokens, filter, category, brand]);
  const after = cursor ? fromCursor(cursor, scope, revision) : undefined;
  if (after && !storage.sql.exec("SELECT 1 FROM products WHERE id=?", after).toArray().length)
    throw new ApiError("VALIDATION", "Некорректная страница товаров");
  const filtersSql = [filters[filter]];
  const params: SqlStorageValue[] = [];
  if (q.trim()) {
    filtersSql.push(
      tokens.length
        ? "p.id IN (SELECT product_id FROM seller_product_search WHERE seller_product_search MATCH ?)"
        : "0",
    );
    if (tokens.length)
      params.push(
        tokens
          .slice(0, 8)
          .map((token) => `"${token}"*`)
          .join(" AND "),
      );
  }
  if (category) {
    filtersSql.push(`p.category_id IN (WITH RECURSIVE subtree(id) AS (
      SELECT id FROM categories WHERE id=? UNION SELECT c.id FROM categories c JOIN subtree s ON c.parent_id=s.id)
      SELECT id FROM subtree)`);
    params.push(category);
  }
  if (brand) {
    filtersSql.push("p.brand_id=?");
    params.push(brand);
  }
  const page = after
    ? " AND (p.storefront_position,p.id)>((SELECT storefront_position FROM products WHERE id=?),?)"
    : "";
  const total = storage.sql
    .exec<{ count: number }>(`SELECT count(*) AS count FROM products p WHERE ${filtersSql.join(" AND ")}`, ...params)
    .one().count;
  const offset = after
    ? storage.sql
        .exec<{ count: number }>(
          `SELECT count(*) AS count FROM products p
    WHERE ${filtersSql.join(" AND ")} AND (p.storefront_position,p.id)<=((SELECT storefront_position FROM products WHERE id=?),?)`,
          ...params,
          after,
          after,
        )
        .one().count
    : 0;
  const rows = storage.sql
    .exec<Row>(
      `${summary} WHERE ${filtersSql.join(" AND ")}${page} ORDER BY p.storefront_position,p.id LIMIT ?`,
      ...params,
      ...(after ? [after, after] : []),
      pageSize + 1,
    )
    .toArray();
  const items: SellerProductRow[] = rows
    .slice(0, pageSize)
    .map(({ image, reviewsEnabled, ratingCount, ratingSum, ...row }) => ({
      rating: ratingFrom(Boolean(reviewsEnabled), ratingCount, ratingSum),
      ...row,
      madeToOrder: !!row.madeToOrder,
      image: documentImage(image, shopId, origin),
    }));
  return {
    items,
    total,
    offset,
    nextCursor:
      rows.length > pageSize
        ? btoa(encodeURIComponent(JSON.stringify({ scope, version: revision, id: items.at(-1)?.id })))
        : null,
  };
}

export function sellerProduct(
  storage: DurableObjectStorage,
  shopId: string,
  id: string,
  origin: string,
): SellerProduct {
  type ProductRow = Omit<SellerProduct, "variants" | "photos" | "recommendationIds" | "rating" | "madeToOrder"> & {
    madeToOrder: number;
    recommendationIds: string;
  };
  const [product] = storage.sql
    .exec<ProductRow>(
      `SELECT p.made_to_order AS madeToOrder,p.waiting_count AS waitingCount,p.id,p.name,p.description,p.ingredients,p.storage_notes AS storageNotes,
    NULLIF(p.category_id,?) AS categoryId,p.brand_id AS brandId,p.recommendations,p.recommendation_ids AS recommendationIds,
    p.revision,p.sale_pause AS salePause,${statusSql} AS status FROM products p WHERE p.id=?`,
      uncategorizedId,
      id,
    )
    .toArray();
  if (!product) throw new ApiError("NOT_FOUND", "Товар не найден");
  const variants = storage.sql
    .exec<Omit<SellerVariant, "visible"> & { visible: number }>(
      `
    SELECT guide_minor AS guideMinor,waiting_count AS waitingCount,id,name,price_minor AS priceMinor,old_price_minor AS oldPriceMinor,promo_starts_at AS promoStartsAt,promo_ends_at AS promoEndsAt,visible,stock,stock_revision AS stockRevision,
    purchased,sale_pause AS salePause FROM variants WHERE product_id=? ORDER BY position,id`,
      id,
    )
    .toArray()
    .map(({ promoStartsAt, promoEndsAt, ...row }) => ({
      ...row,
      visible: Boolean(row.visible),
      ...(promoStartsAt != null && { promoStartsAt }),
      ...(promoEndsAt != null && { promoEndsAt }),
    }));
  const photos = storage.sql
    .exec<{ id: string; image: string }>(
      `SELECT m.id,${mediaJsonSql} AS image FROM product_photos pp
    JOIN media m ON m.id=pp.media_id WHERE pp.product_id=? AND m.ready=1 AND m.status='attached' ORDER BY pp.position`,
      id,
    )
    .toArray()
    .flatMap(({ id, image }) => {
      const photo = documentImage(image, shopId, origin);
      return photo ? [{ id, image: photo }] : [];
    });
  return {
    ...product,
    madeToOrder: !!product.madeToOrder,
    recommendationIds: JSON.parse(product.recommendationIds),
    variants,
    photos,
  };
}

// The same product predicates as the catalogue; one aggregate, no product pages.
export function sellerStockSummary(storage: DurableObjectStorage) {
  return storage.sql
    .exec<{ version: number; lowStockCount: number; outOfStockCount: number }>(`
    SELECT (SELECT version+seller_stock_version+COALESCE((SELECT max(number) FROM orders),0) FROM catalog_state WHERE id=1) AS version,
      COUNT(*) FILTER (WHERE ${filters.low_stock}) AS lowStockCount,
      COUNT(*) FILTER (WHERE ${filters.out_of_stock}) AS outOfStockCount
    FROM products p`)
    .one();
}
