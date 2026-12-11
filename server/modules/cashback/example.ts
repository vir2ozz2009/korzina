import { z } from "zod";
import { cartTotals } from "../../../src/shared/cart-totals";
import type { Cart } from "../../../src/shared/contracts/cart";
import { cashbackSelection, cashbackTerms } from "../../../src/shared/contracts/cashback";
import { formatMinor, subtractMinor } from "../../../src/shared/money";
import type { ShopEnv } from "../../shop/env";
import { documentImage } from "../catalog/images";
import { mediaJsonSql } from "../catalog/queries";
import { calculatePromo, promoLabel } from "../promo/calculate";
import { effectivePrice, promoContext } from "../promo/cart";
import { bundleComponents } from "../promo/group-catalog";
import { calculateCashback } from "./calculate";

export const cashbackExampleInput = z.strictObject({
  terms: cashbackTerms,
  availableMinor: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  selection: cashbackSelection,
  lines: z
    .array(z.strictObject({ variantId: z.string().min(1).max(120), quantity: z.number().int().min(1).max(999) }))
    .max(50)
    .refine((lines) => new Set(lines.map((line) => line.variantId)).size === lines.length)
    .optional(),
});
export function cashbackExample(env: ShopEnv["Bindings"], input: z.infer<typeof cashbackExampleInput>) {
  const now = Date.now();
  const effective = effectivePrice("v.", env.features.promotions, now);
  const currency = env.storage.sql
    .exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1")
    .one().currency;
  const catalog = env.storage.sql
    .exec<{
      variantId: string;
      productId: string;
      categoryId: string | null;
      name: string;
      unit: string;
      priceMinor: number;
      oldPriceMinor: number | null;
      stock: number | null;
      photo: string | null;
    }>(
      `SELECT v.id AS variantId,p.id AS productId,p.category_id AS categoryId,p.name,v.name AS unit,${effective.price} AS priceMinor,${effective.old} AS oldPriceMinor,v.stock,
      (SELECT ${mediaJsonSql} FROM product_photos pp JOIN media m ON m.id=pp.media_id WHERE pp.product_id=p.id AND m.status='attached' AND m.ready=1 ORDER BY (pp.media_id=v.photo_id) DESC,pp.position LIMIT 1) AS photo
      FROM variants v JOIN products p ON p.id=v.product_id WHERE v.visible AND v.product_available AND NOT v.product_paused AND v.sale_pause IS NULL AND (v.stock IS NULL OR v.stock>0) ORDER BY p.name,v.position,v.id LIMIT 250`,
    )
    .toArray()
    .map(({ photo, ...row }) => ({ ...row, image: documentImage(photo, env.shop.id, env.media.MEDIA_PUBLIC_URL) }));
  const selected = input.lines ?? catalog.slice(0, 2).map((row) => ({ variantId: row.variantId, quantity: 1 }));
  const lines = selected.flatMap(({ variantId, quantity }) => {
    const row = catalog.find((item) => item.variantId === variantId);
    if (!row) return [];
    return [{ ...row, quantity: Math.min(quantity, row.stock ?? 999), available: true }];
  });
  const cart: Cart = { revision: 0, currency, ...cartTotals(lines) };
  // This context explicitly skips receiving/cart lookups and excludes personal offers.
  const context = env.features.promotions
    ? promoContext(env.storage, "cashback-example", true, { code: null, alternative: null }, now, false, null, false)
    : null;
  const priced = context
    ? calculatePromo(
        cart,
        context.candidates,
        context.buyer,
        (terms) => promoLabel(terms, (value) => formatMinor(value, currency)),
        undefined,
        bundleComponents(env.storage, context.candidates, now),
      )
    : cart;
  const quotedCart = input.selection.withoutDiscounts
    ? {
        ...cart,
        ...cartTotals(
          cart.lines.map((line) => ({
            ...line,
            priceMinor: line.oldPriceMinor ?? line.priceMinor,
            oldPriceMinor: null,
          })),
        ),
      }
    : priced;
  const quote = calculateCashback(quotedCart, input.terms, input.availableMinor, input.selection);
  return { cart: quotedCart, quote, catalog, totalMinor: subtractMinor(quotedCart.totalMinor, quote.spendMinor) };
}
