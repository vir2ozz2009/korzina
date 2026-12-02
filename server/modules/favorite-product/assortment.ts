import type { z } from "zod";
import type {
  FavoriteProductItem,
  FavoriteProductPage,
  FavoriteProductTerms,
  FavoriteVariant,
  favoriteListInput,
} from "../../../src/shared/contracts/favorite-product";
import { ApiError } from "../../../src/shared/errors";
import type { ShopEnv } from "../../shop/env";
import { catalogImage } from "../catalog/images";
import { effectivePrice } from "../promo/cart";
import { favoriteUnitPrice } from "./prices";
import { publishedProduct } from "./program";

type Input = z.infer<typeof favoriteListInput>;
type Env = ShopEnv["Bindings"];
type Variant = Pick<FavoriteVariant, "id" | "name" | "stock" | "baseMinor" | "priceMinor"> & { available: number };
type Item = { id: string; name: string; photo: string | null; variants: string };
const inStock = "v.sale_pause IS NULL AND NOT v.product_paused AND (v.stock IS NULL OR v.stock>0)";
const visibleProduct = `${publishedProduct} AND (s.hide_out_of_stock=0 OR NOT p.catalog_sold_out)`;

function listContext(storage: DurableObjectStorage) {
  return storage.sql
    .exec<{ version: number; selection: number; currency: string }>(
      "SELECT version,selection_version AS selection,currency FROM catalog_state WHERE id=1",
    )
    .one();
}

function productSql(env: Env, now: number) {
  const price = effectivePrice("v.", env.features.promotions, now);
  return `SELECT p.id,p.name,
    (SELECT pp.media_id FROM product_photos pp JOIN media m ON m.id=pp.media_id
      WHERE pp.product_id=p.id AND m.ready=1 AND m.status='attached' ORDER BY pp.position LIMIT 1) AS photo,
    (SELECT json_group_array(json_object('id',id,'name',name,'stock',stock,
      'baseMinor',base,'priceMinor',price,'available',available)) FROM
      (SELECT v.id,v.name,v.stock,COALESCE(${price.old},${price.price}) AS base,${price.price} AS price,
        ${inStock} AS available FROM variants v WHERE v.product_id=p.id AND v.visible=1
          AND (s.hide_out_of_stock=0 OR (${inStock})) ORDER BY v.position,v.id)) AS variants
    FROM products p CROSS JOIN catalog_state s WHERE s.id=1 AND ${visibleProduct}`;
}

function itemOf(env: Env, row: Item, currency: string, rateBps: number | null): FavoriteProductItem {
  const variants = (JSON.parse(row.variants) as Variant[]).map((item): FavoriteVariant => {
    const favoriteMinor = rateBps === null ? null : favoriteUnitPrice(item.baseMinor, rateBps, currency);
    const expectedMinor = Math.min(item.priceMinor, favoriteMinor ?? item.priceMinor);
    return {
      ...item,
      available: Boolean(item.available),
      favoriteMinor,
      expectedMinor,
      reason: expectedMinor >= item.baseMinor ? null : item.priceMinor === expectedMinor ? "sale" : "favorite",
    };
  });
  return {
    productId: row.id,
    name: row.name,
    image: catalogImage(row.photo, env.shop.id, env.media.MEDIA_PUBLIC_URL),
    variants,
  };
}

function searchTokens(value: string) {
  return (value.match(/[\p{L}\p{N}]+/gu) ?? [])
    .slice(0, 8)
    .map((term) => `"${term}"*`)
    .join(" AND ");
}

function listCursor(input: Input, context: ReturnType<typeof listContext>, revision: number | null) {
  const version = JSON.stringify([context.version, context.selection, revision, input.q ?? ""]);
  const parse = () => {
    if (!input.cursor) return "";
    let row: unknown;
    try {
      row = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(input.cursor), (char) => char.charCodeAt(0))));
    } catch {}
    if (!Array.isArray(row) || typeof row[1] !== "string" || row[1].length > 120)
      throw new ApiError("VALIDATION", "Некорректная страница списка");
    if (row[0] !== version) throw new ApiError("VERSION_CONFLICT", "Список изменился. Обновите страницу");
    return row[1];
  };
  return {
    after: parse(),
    next: (id: string) =>
      btoa(
        Array.from(new TextEncoder().encode(JSON.stringify([version, id])), (byte) => String.fromCharCode(byte)).join(
          "",
        ),
      ),
  };
}

export function favoriteProducts(
  env: Env,
  input: Input,
  program: { terms: FavoriteProductTerms; revision: number } | null,
  now = Date.now(),
): FavoriteProductPage {
  const context = listContext(env.storage);
  const cursor = listCursor(input, context, program?.revision ?? null);
  const token = searchTokens(input.q ?? "");
  const ids =
    program?.terms.assortment.mode === "selected" ? JSON.stringify(program.terms.assortment.productIds) : null;
  const rows = env.storage.sql
    .exec<Item>(
      `${productSql(env, now)} AND p.id>?
    ${ids === null ? "" : "AND p.id IN (SELECT value FROM json_each(?))"}
    ${token ? "AND p.id IN (SELECT product_id FROM catalog_search WHERE catalog_search MATCH ?)" : ""}
    ORDER BY p.id LIMIT ?`,
      cursor.after,
      ...(ids === null ? [] : [ids]),
      ...(token ? [token] : []),
      input.limit + 1,
    )
    .toArray();
  const current = rows.slice(0, input.limit);
  const last = current.at(-1);
  return {
    items: current.map((row) => itemOf(env, row, context.currency, program?.terms.rateBps ?? null)),
    next: rows.length > current.length && last ? cursor.next(last.id) : null,
    currency: context.currency,
  };
}

export function favoriteProductByVariant(
  env: Env,
  terms: FavoriteProductTerms,
  variantId: string,
  currency: string,
  now: number,
) {
  const row = env.storage.sql
    .exec<Item>(`${productSql(env, now)} AND p.id=(SELECT product_id FROM variants WHERE id=?)`, variantId)
    .toArray()[0];
  if (!row) return;
  return itemOf(env, row, currency, terms.rateBps);
}

export function favoriteProductById(env: Env, productId: string, rateBps: number, currency: string, now: number) {
  const row = env.storage.sql.exec<Item>(`${productSql(env, now)} AND p.id=?`, productId).toArray()[0];
  return row ? itemOf(env, row, currency, rateBps) : null;
}
