import { cartTotals } from "../../../src/shared/cart-totals";
import type { Cart, CartLine } from "../../../src/shared/contracts/cart";
import type { TopupGoal, TopupTile } from "../../../src/shared/contracts/cart-topup";
import type { Candidate } from "../../../src/shared/promo/calculate";
import type { TopupPricing } from "../../../src/shared/promo/hint-source";
import { effectivePrice } from "../promo/cart";
import { currentProductPhotos, type PhotoSource } from "./current-photos";

type Variant = {
  id: string;
  productId: string;
  categoryId: string;
  brandId: string | null;
  name: string;
  unit: string;
  photoId: string | null;
  priceMinor: number;
  oldPriceMinor: number | null;
  stock: number | null;
  nextPriceAt: number | null;
};
type RankedProduct = { variants: Variant[]; distance: number; closes: boolean };

export function topupVariants(
  storage: DurableObjectStorage,
  cart: Cart,
  now: number,
  promotions: boolean,
  options: { offer?: Candidate; product?: string; variant?: string; after?: string; browse?: boolean },
) {
  const price = effectivePrice("v.", promotions, now);
  const scope = options.offer?.terms.scope;
  const scopeColumn = scope?.type === "variants" ? "v.id" : scope?.type === "products" ? "p.id" : "p.category_id";
  const scoped = scope && scope.type !== "all";
  const rows = storage.sql.exec<Variant>(
    `SELECT v.id,p.id AS productId,p.category_id AS categoryId,p.brand_id AS brandId,p.name,
        v.name AS unit,v.photo_id AS photoId,${price.price} AS priceMinor,${price.old} AS oldPriceMinor,v.stock,
        ${promotions ? `CASE WHEN v.promo_starts_at>${now} THEN v.promo_starts_at WHEN v.promo_ends_at>${now} THEN v.promo_ends_at END` : "NULL"} AS nextPriceAt
      FROM products p JOIN variants v ON v.product_id=p.id
      WHERE p.visible=1 AND p.published=1 AND p.sale_pause IS NULL AND NOT p.made_to_order
        AND v.visible=1 AND v.product_available AND NOT v.product_paused AND v.sale_pause IS NULL
        AND (v.stock IS NULL OR v.stock>0) AND ${price.price}>0
        ${scoped ? `AND ${scopeColumn} IN (SELECT value FROM json_each(?))` : ""}
        ${options.product ? "AND p.id=?" : ""}
        ${options.variant ? "AND v.id=?" : ""}
        ${options.after ? (options.product ? "AND v.id>?" : "AND p.id>?") : ""}
      ORDER BY p.id,v.id`,
    ...(scoped ? [JSON.stringify(scope.ids)] : []),
    ...(options.product ? [options.product] : []),
    ...(options.variant ? [options.variant] : []),
    ...(options.after ? [options.after] : []),
  );
  const quantities = new Map(cart.lines.map(({ variantId, quantity }) => [variantId, quantity]));
  const result: Variant[] = [];
  let products = 0;
  let lastProduct: string | undefined;
  for (const row of rows) {
    const count = quantities.get(row.id) ?? 0;
    if (!options.browse && (count >= Math.min(999, row.stock ?? 999) || (!count && quantities.size >= 50))) continue;
    if (options.product && result.length >= 51) break;
    if (options.browse && !options.product && row.productId !== lastProduct) {
      if (++products > 21) break;
      lastProduct = row.productId;
    }
    result.push(row);
  }
  return result;
}

function candidateLine(v: Variant, quantity: number): CartLine {
  return {
    variantId: v.id,
    productId: v.productId,
    categoryId: v.categoryId,
    name: v.name,
    unit: v.unit,
    quantity,
    priceMinor: v.priceMinor,
    oldPriceMinor: v.oldPriceMinor,
    nextPriceAt: v.nextPriceAt,
    stock: v.stock,
    available: true,
    image: null,
  };
}

export function rankTopup(
  rows: Variant[],
  cart: Cart,
  goal: TopupGoal,
  base: (cart: Cart) => number,
  pricing: TopupPricing | undefined,
  order: string[],
) {
  const ranked = new Map<string, RankedProduct>();
  const indices = new Map(cart.lines.map((line, index) => [line.variantId, index]));
  for (const variant of rows) {
    let increment = variant.priceMinor;
    if (pricing?.complex) {
      const lines = cart.lines.map((line) => ({ ...line, priceMinor: line.catalogPriceMinor ?? line.priceMinor }));
      const index = indices.get(variant.id);
      const line = candidateLine(variant, index === undefined ? 1 : lines[index].quantity + 1);
      if (index === undefined) lines.push(line);
      else lines[index] = line;
      increment = base(pricing.project({ ...cart, ...cartTotals(lines), adjustments: [] })) - goal.baseMinor;
    }
    if (increment <= 0) continue;
    const closes = increment >= goal.missingMinor;
    const distance = Math.abs(variant.priceMinor - goal.missingMinor);
    const product = ranked.get(variant.productId);
    if (!product) ranked.set(variant.productId, { variants: [variant], closes, distance });
    else {
      product.variants.push(variant);
      if (distance < product.distance || (distance === product.distance && closes)) {
        product.distance = distance;
        product.closes = closes;
      }
    }
  }
  const retained = new Set(order);
  const added = [...ranked.entries()].filter(([id]) => !retained.has(id));
  added.sort(([, a], [, b]) => a.distance - b.distance || Number(b.closes) - Number(a.closes));
  const tail = added.slice(3);
  for (let i = tail.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tail[i], tail[j]] = [tail[j], tail[i]];
  }
  return [
    ...[...retained].flatMap((id) => {
      const item = ranked.get(id);
      return item ? [item.variants] : [];
    }),
    ...[...added.slice(0, 3), ...tail].map(([, item]) => item.variants),
  ].slice(0, 20);
}

export function topupTiles(source: PhotoSource, groups: Variant[][], limit: number): TopupTile[] {
  const photos = currentProductPhotos(
    source,
    groups.map(([v]) => ({ productId: v.productId, image: null })),
  );
  return groups.map((variants, index) => {
    const [v] = variants;
    const items = variants.toSorted((a, b) => a.priceMinor - b.priceMinor).slice(0, limit);
    return {
      variantCount: variants.length,
      tile: {
        id: v.productId,
        name: v.name,
        categoryId: v.categoryId,
        brandId: v.brandId,
        image: photos[index].image,
        variants: items.map(({ id, unit, photoId }) => ({ id, name: unit, photoId })),
      },
      offers: items.map(({ id, productId, priceMinor, oldPriceMinor, stock }) => ({
        id,
        productId,
        priceMinor,
        oldPriceMinor,
        stock,
        available: true,
        visible: true,
      })),
    };
  });
}

export function groupTopupVariants(rows: Variant[]) {
  const groups = new Map<string, Variant[]>();
  for (const row of rows) {
    const group = groups.get(row.productId);
    if (group) group.push(row);
    else groups.set(row.productId, [row]);
  }
  return [...groups.values()];
}
