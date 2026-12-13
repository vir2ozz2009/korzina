import { z } from "zod";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { ApiError } from "../../../src/shared/errors";
import { regularOfferLines } from "../favorite-product/prices";
import { assess } from "../promo/calculate";
import { scopedPositionSubtotal } from "../promo/order-minimum";

export const personalOfferWhere = `l.customer=? AND COALESCE(l.source,'')<>'regular' AND p.state='published' AND (p.starts_at IS NULL OR p.starts_at<=?) AND (p.ends_at IS NULL OR p.ends_at>?)
    AND (l.goal='permanent' OR NOT EXISTS(SELECT 1 FROM promo_uses u WHERE u.offer_id=p.id AND u.released_at IS NULL))`;

const cursorInput = z.object({
  scope: z.string(),
  revision: z.string(),
  issued: z.number(),
  ends: z.number().nullable(),
  id: z.string(),
  asOf: z.number(),
});
export function buyerPersonalOffers(
  storage: DurableObjectStorage,
  subject: string,
  scope: string,
  cursor?: string,
  now = Date.now(),
  cart?: Cart,
  selected?: string,
) {
  const revision = storage.sql
    .exec<{ rev: string }>(
      `SELECT CAST(COUNT(*) AS TEXT)||':'||CAST(COALESCE(SUM(p.revision),0) AS TEXT)||':'||COALESCE((SELECT CAST(revision AS TEXT) FROM buyer_order_revisions WHERE customer=?),'0') AS rev FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id WHERE l.customer=? AND COALESCE(l.source,'')<>'regular'`,
      subject,
      subject,
    )
    .one().rev;
  let after: z.infer<typeof cursorInput> | undefined;
  if (cursor)
    try {
      after = cursorInput.parse(JSON.parse(cursor));
      if (
        after.scope !== scope ||
        after.revision !== revision ||
        after.asOf > now ||
        storage.sql
          .exec(
            "SELECT 1 FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id WHERE l.customer=? AND COALESCE(l.source,'')<>'regular' AND p.ends_at>? AND p.ends_at<=? LIMIT 1",
            subject,
            after.asOf,
            now,
          )
          .toArray().length
      )
        throw new Error();
    } catch {
      throw new ApiError("VERSION_CONFLICT", "Список обновился");
    }
  const rows = storage.sql
    .exec<{
      id: string;
      terms: string;
      goal: "next" | "permanent";
      ends: number | null;
      issued: number;
      source: "referral" | null;
    }>(
      `SELECT p.id,p.terms,l.goal,p.ends_at AS ends,l.issued_at AS issued,l.source FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id
    WHERE (? IS NULL OR p.id=?) AND ${personalOfferWhere}
    AND (? IS NULL OR COALESCE(p.ends_at,9223372036854775807)>COALESCE(?,9223372036854775807)
      OR (COALESCE(p.ends_at,9223372036854775807)=COALESCE(?,9223372036854775807)
        AND (l.issued_at<? OR (l.issued_at=? AND p.id>?))))
    ORDER BY p.ends_at IS NULL,p.ends_at,l.issued_at DESC,p.id LIMIT 11`,
      selected ?? null,
      selected ?? null,
      subject,
      now,
      now,
      after?.issued ?? null,
      after?.ends ?? null,
      after?.ends ?? null,
      after?.issued ?? null,
      after?.issued ?? null,
      after?.id ?? "",
    )
    .toArray();
  const last = rows[9];
  return {
    items: rows.slice(0, 10).map((row) => {
      const terms = JSON.parse(row.terms) as PromoTerms;
      const eligibility =
        cart &&
        assess(
          {
            id: row.id,
            ...(row.source ? { source: row.source } : {}),
            revision: 0,
            terms,
            status: "active",
            used: 0,
            personalUsed: 0,
            personal: { goal: row.goal, issuedAt: row.issued, expiresAt: row.ends },
          },
          regularOfferLines(cart).filter((line) => line.available && line.quantity > 0),
          { confirmed: true, completed: 0, exactUsed: false },
          undefined,
          scopedPositionSubtotal(terms, cart),
        );
      return {
        id: row.id,
        name: terms.name,
        ...(row.source ? { source: row.source } : {}),
        goal: row.goal,
        kind: terms.kind,
        code: terms.code,
        discount: terms.discount,
        delivery: terms.delivery,
        scope: terms.scope,
        minimumMinor: terms.minimumMinor ?? 0,
        expiresAt: row.ends,
        reason: eligibility && "reason" in eligibility ? eligibility.reason : null,
        missingMinor: eligibility && "missingMinor" in eligibility ? eligibility.missingMinor : undefined,
      };
    }),
    nextCursor:
      rows.length > 10 && last
        ? JSON.stringify({ scope, revision, issued: last.issued, ends: last.ends, id: last.id, asOf: now })
        : null,
    revision,
    asOf: new Date(now).toISOString(),
  };
}
