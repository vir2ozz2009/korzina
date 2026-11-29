import { z } from "zod";
import { ApiError } from "../../../src/shared/errors";
import type { ShopEnv } from "../../shop/env";
import { readCartState } from "../cart/cart-state";
import { promoContext } from "../promo/cart";
import { assessPublicCandidates, describePublicPromos } from "../promo/public-cart";

const cursorInput = z.object({
  scope: z.string(),
  revision: z.string(),
  offset: z.number().int().nonnegative(),
  asOf: z.number(),
});
export function profilePublicOffers(
  env: ShopEnv["Bindings"],
  subject: string,
  confirmed: boolean,
  scope: string,
  cursor?: string,
  now = Date.now(),
) {
  const sql = env.storage.sql;
  const revision = sql
    .exec<{ value: string }>(
      `SELECT CAST(COUNT(*) AS TEXT)||':'||CAST(COALESCE(SUM(revision),0) AS TEXT)||':'||CAST(COALESCE(MAX(updated_at),0) AS TEXT)||':'||COALESCE((SELECT value FROM settings WHERE key='seller_orders_revision'),'0') AS value FROM promo_offers`,
    )
    .one().value;
  let after: z.infer<typeof cursorInput> | undefined;
  if (cursor)
    try {
      after = cursorInput.parse(JSON.parse(cursor));
      if (
        after.scope !== scope ||
        after.revision !== revision ||
        after.asOf > now ||
        sql
          .exec(
            "SELECT 1 FROM promo_offers WHERE (starts_at>? AND starts_at<=?) OR (ends_at>? AND ends_at<=?) LIMIT 1",
            after.asOf,
            now,
            after.asOf,
            now,
          )
          .toArray().length
      )
        throw new Error();
    } catch {
      throw new ApiError("VERSION_CONFLICT", "Список обновился");
    }
  const { cart } = readCartState(env.storage, subject, {
    id: env.shop.id,
    mediaOrigin: env.media.MEDIA_PUBLIC_URL,
    promotions: true,
    now,
  });
  const context = promoContext(env.storage, subject, confirmed, { code: null, alternative: null }, now, true);
  const all = describePublicPromos(env.storage, assessPublicCandidates(context.candidates, cart, context.buyer, true));
  const offset = after?.offset ?? 0;
  return {
    items: all.slice(offset, offset + 10),
    nextCursor: all.length > offset + 10 ? JSON.stringify({ scope, revision, offset: offset + 10, asOf: now }) : null,
    revision,
    asOf: new Date(now).toISOString(),
  };
}
