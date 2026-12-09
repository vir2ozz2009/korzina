import type { CatalogListInput } from "../../../src/shared/contracts/catalog-list";
import { ApiError } from "../../../src/shared/errors";
import { soldRank } from "./queries";

const limit = 16;
type Key = string | number;
type Cursor = { filter: string; key: Key; id: string; version: number; selectionVersion: number; sold: number };

function readCursor(encoded: string, filter: string): Cursor {
  try {
    const value = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))),
    ) as Cursor;
    if (
      value.filter === filter &&
      typeof value.id === "string" &&
      value.id &&
      (typeof value.key === "string" || Number.isSafeInteger(value.key)) &&
      Number.isSafeInteger(value.version) &&
      Number.isSafeInteger(value.selectionVersion)
    )
      return value;
  } catch {}
  throw new ApiError("VALIDATION", "Некорректная страница каталога");
}

function encode(value: Cursor) {
  return btoa(
    Array.from(new TextEncoder().encode(JSON.stringify(value)), (byte) => String.fromCharCode(byte)).join(""),
  );
}

export function selectionConditions(input: CatalogListInput, previewIds?: string[]) {
  const clauses = ["p.published=1", "p.visible=1", "p.has_catalog_offer=1"];
  const params: SqlStorageValue[] = [];
  if (input.scope.startsWith("collection:")) {
    clauses.push("p.available_price IS NOT NULL");
    if (previewIds) {
      clauses.push("p.id IN (SELECT value FROM json_each(?))");
      params.push(JSON.stringify(previewIds));
    } else {
      clauses.push("p.id IN (SELECT product_id FROM collection_products WHERE collection_id=?)");
      params.push(input.scope.slice(11));
    }
  }

  if (input.inStock || input.min !== undefined || input.max !== undefined)
    clauses.push("p.available_price IS NOT NULL");
  for (const [operator, price] of [
    [">=", input.min],
    ["<=", input.max],
  ] as const) {
    if (price === undefined) continue;
    clauses.push(`p.available_price${operator}?`);
    params.push(price);
  }
  for (const category of [input.scope.startsWith("category:") ? input.scope.slice(9) : undefined, input.cat]) {
    if (!category) continue;
    clauses.push(`p.category_id IN (WITH RECURSIVE subtree(id) AS (
      SELECT id FROM categories WHERE id=? AND visible=1 AND NOT EXISTS(
        WITH RECURSIVE ancestors(id,parent_id,visible) AS (
          SELECT id,parent_id,visible FROM categories WHERE id=?
          UNION SELECT c.id,c.parent_id,c.visible FROM categories c JOIN ancestors a ON a.parent_id=c.id
        ) SELECT 1 FROM ancestors WHERE visible=0
      )
      UNION SELECT c.id FROM categories c JOIN subtree s ON c.parent_id=s.id WHERE c.visible=1
    ) SELECT id FROM subtree)`);
    params.push(category, category);
  }
  if (input.scope.startsWith("brand:")) {
    clauses.push("p.brand_id IN (SELECT id FROM brands WHERE id=? AND visible=1)");
    params.push(input.scope.slice(6));
  }
  if (input.brands) {
    const ids = [...new Set(input.brands.split(",").filter(Boolean))];
    if (ids.length) {
      clauses.push(`p.brand_id IN (SELECT id FROM brands WHERE visible=1 AND id IN (${ids.map(() => "?").join(",")}))`);
      params.push(...ids);
    }
  }
  return { clauses, params };
}

export function readSelection(storage: DurableObjectStorage, input: CatalogListInput, previewIds?: string[]) {
  const collection = input.scope.startsWith("collection:") ? input.scope.slice(11) : undefined;
  if (
    collection &&
    !previewIds &&
    !storage.sql
      .exec(
        `SELECT 1 FROM materials a WHERE a.id=? AND a.kind='collections' AND a.published=1
    AND EXISTS(SELECT 1 FROM collection_products cp JOIN products p ON p.id=cp.product_id WHERE cp.collection_id=a.id AND p.published=1 AND p.visible=1 AND p.available_price IS NOT NULL)`,
        collection,
      )
      .toArray().length
  )
    throw new ApiError("NOT_FOUND", "Подборка недоступна");
  const state = storage.sql
    .exec<{ version: number; hide: number; selectionVersion: number }>(
      "SELECT version, selection_version AS selectionVersion, hide_out_of_stock AS hide FROM catalog_state WHERE id=1",
    )
    .one();
  const filter = JSON.stringify([
    input.scope,
    input.sort,
    input.min,
    input.max,
    input.brands,
    input.cat,
    input.inStock,
    state.hide,
  ]);
  const cursor = input.cursor ? readCursor(input.cursor, filter) : undefined;
  if (cursor && (cursor.version !== state.version || cursor.selectionVersion !== state.selectionVersion))
    throw new ApiError("VERSION_CONFLICT", "Каталог обновился. Обновите список.");
  if (cursor && cursor.sold !== 0 && cursor.sold !== 1)
    throw new ApiError("VALIDATION", "Некорректная страница каталога");
  const { clauses, params } = selectionConditions(input, previewIds);
  if (state.hide) clauses.push("p.available_price IS NOT NULL");
  const where = clauses.join(" AND ");
  const count = storage.sql
    .exec<{ count: number }>(`SELECT count(*) AS count FROM products p WHERE ${where}`, ...params)
    .one().count;
  const byPrice = input.sort === "price-asc" || input.sort === "price-desc";
  const collectionOrder = collection && (!input.sort || input.sort === "default");
  const position = collectionOrder
    ? previewIds
      ? "(SELECT CAST(key AS INTEGER) FROM json_each(?) WHERE value=p.id)"
      : "(SELECT position FROM collection_products WHERE collection_id=? AND product_id=p.id)"
    : undefined;
  const key = byPrice
    ? "coalesce(p.available_price, -1)"
    : input.sort === "name"
      ? "p.name COLLATE NOCASE"
      : (position ?? "p.storefront_position");
  const descending = input.sort === "price-desc";
  const order = descending ? "DESC" : "ASC";
  const comparison = descending ? "<" : ">";
  const pageParams: SqlStorageValue[] = [];
  let page = "";
  if (cursor) {
    if (!byPrice && input.sort !== "name" && !collectionOrder) {
      page = `AND (${soldRank}, p.storefront_position, p.id) > (?,?,?)`;
      pageParams.push(cursor.sold, cursor.key, cursor.id);
    } else if (!byPrice) {
      page = `AND (${soldRank}, ${key}, p.id) > (?,?,?)`;
      if (collectionOrder) pageParams.push(previewIds ? JSON.stringify(previewIds) : (collection ?? ""));
      pageParams.push(cursor.sold, cursor.key, cursor.id);
    } else if (cursor.sold) {
      page = `AND p.available_price IS NULL AND p.id ${comparison} ?`;
      pageParams.push(cursor.id);
    } else {
      page = `AND (p.available_price IS NULL OR (p.available_price, p.id) ${comparison} (?,?))`;
      pageParams.push(cursor.key, cursor.id);
    }
  }
  const sort = byPrice
    ? `p.available_price ${order} NULLS LAST, p.id ${order}`
    : input.sort === "name"
      ? `${soldRank}, ${key}, p.id`
      : collectionOrder
        ? `${soldRank}, key, p.id`
        : `${soldRank}, p.storefront_position, p.id`;
  const rows = storage.sql
    .exec<{ id: string; key: Key; sold: number }>(
      `SELECT p.id, ${key} AS key, ${soldRank} AS sold FROM products p WHERE ${where} ${page}
      ORDER BY ${sort} LIMIT ?`,
      ...(collectionOrder ? [previewIds ? JSON.stringify(previewIds) : (collection ?? "")] : []),
      ...params,
      ...pageParams,
      limit + 1,
    )
    .toArray();
  const current = rows.slice(0, limit);
  const last = current.at(-1);
  return {
    catalogVersion: state.version,
    count,
    ids: current.map((row) => row.id),
    next:
      last && rows.length > limit
        ? encode({
            filter,
            key: last.key,
            id: last.id,
            sold: last.sold,
            version: state.version,
            selectionVersion: state.selectionVersion,
          })
        : null,
  };
}
