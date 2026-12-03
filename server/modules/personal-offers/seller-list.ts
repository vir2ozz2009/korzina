import { z } from "zod";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { ApiError } from "../../../src/shared/errors";

const cursorInput = z.object({
  revision: z.string(),
  recipientId: z.string().nullable(),
  filter: z.enum(["active", "history"]),
  query: z.string(),
  issued: z.number(),
  id: z.string(),
  asOf: z.number(),
});
export function sellerPersonalOffers(
  storage: DurableObjectStorage,
  recipientId?: string,
  filter = "active",
  cursor?: string,
  query = "",
) {
  if (filter !== "active" && filter !== "history") throw new ApiError("VALIDATION", "Неизвестный фильтр");
  const q = query.trim().toLocaleLowerCase("ru");
  const digits = /^[+\d\s()-]+$/u.test(q) ? q.replace(/\D/gu, "") : "";
  if (q && ((digits && digits.length < 4) || (!digits && q.length < 2)))
    throw new ApiError("VALIDATION", "Введите минимум 2 буквы или 4 цифры");
  const meta = storage.sql
    .exec<{ revision: string; currency: string }>(
      `SELECT CAST(COUNT(*) AS TEXT)||':'||CAST(COALESCE(SUM(p.revision),0) AS TEXT)||':'||COALESCE((SELECT value FROM settings WHERE key='seller_orders_revision'),'0') AS revision, (SELECT currency FROM catalog_state WHERE id=1) AS currency FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id`,
    )
    .one();
  const revision = meta.revision;
  let after: z.infer<typeof cursorInput> | undefined;
  if (cursor)
    try {
      after = cursorInput.parse(JSON.parse(cursor));
      if (
        after.revision !== revision ||
        after.recipientId !== (recipientId ?? null) ||
        after.filter !== filter ||
        after.query !== q ||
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
      recipientName: string | null;
      recipientPhone: string | null;
      terms: string;
      goal: "next" | "permanent";
      revision: number;
      state: string;
      ends: number | null;
      issued: number;
      used: number;
      source: "referral" | null;
    }>(
      `WITH offers AS (SELECT p.id,r.id AS recipientId,p.terms,l.goal,l.source,p.revision,p.state,p.ends_at AS ends,l.issued_at AS issued,
    (SELECT i.name FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS recipientName,
    (SELECT i.name_key FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS recipientNameKey,
    (SELECT i.phone FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.phone IS NOT NULL AND trim(i.phone)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS recipientPhone,
    (SELECT COUNT(*) FROM promo_uses u WHERE u.offer_id=p.id AND u.released_at IS NULL) AS used
    FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id JOIN customer_refs r ON r.subject=l.customer WHERE (? IS NULL OR r.id=?))
    SELECT * FROM offers WHERE ((state='published' AND (ends IS NULL OR ends>?) AND (goal='permanent' OR used=0))=?)
    AND (?='' OR CASE WHEN ?<>'' THEN instr(replace(replace(replace(replace(replace(coalesce(recipientPhone,''),'+',''),' ',''),'-',''),'(',''),')',''),?)>0 ELSE instr(coalesce(recipientNameKey,''),?)>0 END)
    AND (? IS NULL OR issued<? OR (issued=? AND id>?)) ORDER BY issued DESC,id LIMIT 11`,
      recipientId ?? null,
      recipientId ?? null,
      now,
      Number(filter === "active"),
      q,
      digits,
      digits,
      q,
      after?.issued ?? null,
      after?.issued ?? null,
      after?.issued ?? null,
      after?.id ?? "",
    )
    .toArray();
  const last = rows[9];
  const permanent = recipientId
    ? storage.sql
        .exec<{ id: string; revision: number; terms: string }>(
          `SELECT p.id,p.revision,p.terms FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id JOIN customer_refs r ON r.subject=l.customer
     WHERE r.id=? AND l.goal='permanent' AND p.state='published' AND (p.ends_at IS NULL OR p.ends_at>?) LIMIT 1`,
          recipientId,
          now,
        )
        .toArray()[0]
    : undefined;
  return {
    currency: meta.currency,
    permanent: permanent
      ? { id: permanent.id, revision: permanent.revision, terms: JSON.parse(permanent.terms) as PromoTerms }
      : null,
    items: rows.slice(0, 10).map((row) => ({
      id: row.id,
      ...(row.source ? { source: row.source } : {}),
      recipientId: row.recipientId,
      recipientName: row.recipientName ?? "Покупатель без имени",
      recipientPhone: row.recipientPhone,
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
            query: q,
            issued: last.issued,
            id: last.id,
            asOf: now,
          })
        : null,
    revision,
    asOf: now,
  };
}
