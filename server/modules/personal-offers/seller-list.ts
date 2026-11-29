import { z } from "zod";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { ApiError } from "../../../src/shared/errors";

const cursorInput = z.object({
  revision: z.string(),
  recipientId: z.string().nullable(),
  filter: z.enum(["active", "history"]),
  issued: z.number(),
  id: z.string(),
  asOf: z.number(),
});
export function sellerPersonalOffers(
  storage: DurableObjectStorage,
  recipientId?: string,
  filter = "active",
  cursor?: string,
) {
  if (filter !== "active" && filter !== "history") throw new ApiError("VALIDATION", "Неизвестный фильтр");
  const revision = storage.sql
    .exec<{ revision: string }>(
      `SELECT CAST(COUNT(*) AS TEXT)||':'||CAST(COALESCE(SUM(p.revision),0) AS TEXT)||':'||COALESCE((SELECT value FROM settings WHERE key='seller_orders_revision'),'0') AS revision FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id`,
    )
    .one().revision;
  let after: z.infer<typeof cursorInput> | undefined;
  if (cursor)
    try {
      after = cursorInput.parse(JSON.parse(cursor));
      if (
        after.revision !== revision ||
        after.recipientId !== (recipientId ?? null) ||
        after.filter !== filter ||
        after.asOf > Date.now() ||
        storage.sql
          .exec(
            "SELECT 1 FROM promo_offers p JOIN personal_offer_links l ON l.offer_id=p.id WHERE p.ends_at>? AND p.ends_at<=? LIMIT 1",
            after.asOf,
            Date.now(),
          )
          .toArray().length
      )
        throw new Error();
    } catch {
      throw new ApiError("VERSION_CONFLICT", "Список обновился");
    }
  const now = Date.now();
  const rows = storage.sql
    .exec<{
      id: string;
      recipientId: string;
      terms: string;
      goal: "next" | "permanent";
      revision: number;
      state: string;
      ends: number | null;
      issued: number;
      used: number;
    }>(
      `WITH offers AS (SELECT p.id,r.id AS recipientId,p.terms,l.goal,p.revision,p.state,p.ends_at AS ends,l.issued_at AS issued,
    (SELECT COUNT(*) FROM promo_uses u WHERE u.offer_id=p.id AND u.released_at IS NULL) AS used
    FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id JOIN customer_refs r ON r.subject=l.customer WHERE (? IS NULL OR r.id=?))
    SELECT * FROM offers WHERE ((state='published' AND (ends IS NULL OR ends>?) AND (goal='permanent' OR used=0))=?)
    AND (? IS NULL OR issued<? OR (issued=? AND id>?)) ORDER BY issued DESC,id LIMIT 11`,
      recipientId ?? null,
      recipientId ?? null,
      now,
      Number(filter === "active"),
      after?.issued ?? null,
      after?.issued ?? null,
      after?.issued ?? null,
      after?.id ?? "",
    )
    .toArray();
  const last = rows[9];
  return {
    items: rows.slice(0, 10).map((row) => ({
      id: row.id,
      recipientId: row.recipientId,
      revision: row.revision,
      goal: row.goal,
      terms: JSON.parse(row.terms) as PromoTerms,
      usedCount: row.used,
      issuedAt: row.issued,
      expiresAt: row.ends,
      status:
        row.state === "disabled"
          ? "revoked"
          : row.ends !== null && row.ends <= now
            ? "expired"
            : row.goal === "next" && row.used
              ? "used"
              : "active",
    })),
    nextCursor:
      rows.length > 10 && last
        ? JSON.stringify({
            revision,
            recipientId: recipientId ?? null,
            filter,
            issued: last.issued,
            id: last.id,
            asOf: now,
          })
        : null,
    revision,
    asOf: now,
  };
}
