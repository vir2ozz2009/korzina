import { z } from "zod";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { ApiError } from "../../../src/shared/errors";

export function personalOfferDetail(storage: DurableObjectStorage, id: string) {
  const row = storage.sql
    .exec<{
      id: string;
      recipientId: string;
      recipientName: string | null;
      revision: number;
      terms: string;
      goal: "next" | "permanent";
      state: string;
      ends: number | null;
      issued: number;
      used: number;
      batchId: string | null;
    }>(
      `SELECT p.id,r.id AS recipientId,p.revision,p.terms,l.goal,p.state,p.ends_at AS ends,l.issued_at AS issued,
    (SELECT i.name FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS recipientName,
    (SELECT COUNT(*) FROM promo_uses u WHERE u.offer_id=p.id AND u.released_at IS NULL) AS used,
    (SELECT batch_id FROM personal_issue_batch_items b WHERE b.offer_id=p.id LIMIT 1) AS batchId
    FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id JOIN customer_refs r ON r.subject=l.customer WHERE p.id=?`,
      id,
    )
    .toArray()[0];
  if (!row) throw new ApiError("NOT_FOUND", "Предложение не найдено");
  const status =
    row.state === "disabled"
      ? "revoked"
      : row.ends !== null && row.ends <= Date.now()
        ? "expired"
        : row.goal === "next" && row.used
          ? "used"
          : "active";
  return {
    id: row.id,
    currency: storage.sql.exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1").one().currency,
    recipientId: row.recipientId,
    recipientName: row.recipientName ?? "Покупатель без имени",
    revision: row.revision,
    terms: JSON.parse(row.terms) as PromoTerms,
    goal: row.goal,
    status,
    usedCount: row.used,
    issuedAt: row.issued,
    expiresAt: row.ends,
    batchId: row.batchId,
    allowedActions: { revoke: status === "active" },
  };
}
const cursorSchema = z.object({
  id: z.string(),
  at: z.number(),
  offerId: z.string(),
  revision: z.number(),
  ordersRevision: z.string(),
});
export function personalOfferEvents(
  storage: DurableObjectStorage,
  id: string,
  includeOrder: boolean,
  cursor?: string,
  includeMoney = false,
) {
  const offer = personalOfferDetail(storage, id);
  const ordersRevision = storage.sql
    .exec<{ value: string }>("SELECT value FROM settings WHERE key='seller_orders_revision'")
    .one().value;
  let after: z.infer<typeof cursorSchema> | undefined;
  if (cursor)
    try {
      after = cursorSchema.parse(JSON.parse(cursor));
      if (after.offerId !== id || after.revision !== offer.revision || after.ordersRevision !== ordersRevision)
        throw new Error();
    } catch {
      throw new ApiError("VERSION_CONFLICT", "Список обновился");
    }
  const rows = storage.sql
    .exec<{
      id: string;
      event: string;
      orderNumber: number | null;
      actor: string;
      at: number;
      sourceRevision: number | null;
      restoreState: number | null;
      totalMinor: number | null;
      currency: string | null;
    }>(
      `SELECT h.id,h.event,h.order_number AS orderNumber,h.actor,h.created_at AS at,
      ${includeOrder ? "(SELECT CAST(json_extract(j.value,'$.sourceRevision') AS INTEGER) FROM json_each(o.snapshot,'$.adjustments') j WHERE json_extract(j.value,'$.sourceId')=h.offer_id LIMIT 1)" : "NULL"} AS sourceRevision,
      CASE WHEN h.event<>'restored' THEN NULL
        WHEN EXISTS(SELECT 1 FROM personal_offer_events e WHERE e.offer_id=h.offer_id AND e.event IN ('revoked','replaced') AND e.created_at=h.created_at) THEN -1
        WHEN EXISTS(SELECT 1 FROM personal_offer_events e WHERE e.offer_id=h.offer_id AND e.event IN ('revoked','replaced') AND e.created_at<h.created_at) THEN 1
        ELSE 0 END AS restoreState,
      ${includeOrder && includeMoney ? "i.total_minor" : "NULL"} AS totalMinor,
      ${includeOrder && includeMoney ? "i.currency" : "NULL"} AS currency
      FROM personal_offer_history h
      ${includeOrder ? "LEFT JOIN orders o ON o.number=h.order_number" : ""}
      ${includeOrder && includeMoney ? "LEFT JOIN seller_order_index i ON i.number=h.order_number" : ""}
      WHERE h.offer_id=? AND (? IS NULL OR h.created_at<? OR (h.created_at=? AND h.id>?)) ORDER BY h.created_at DESC,h.id LIMIT 11`,
      id,
      after?.at ?? null,
      after?.at ?? null,
      after?.at ?? null,
      after?.id ?? "",
    )
    .toArray();
  const last = rows[9];
  return {
    items: rows.slice(0, 10).map((row) => ({
      id: row.id,
      type: row.event,
      occurredAt: row.at,
      actorLabel: row.actor === "system" ? "Система" : "Сотрудник",
      ...(row.event === "issued"
        ? { offerRevision: 1 }
        : row.event === "revoked" || row.event === "replaced"
          ? { offerRevision: offer.revision }
          : row.event === "used"
            ? { offerRevision: row.sourceRevision ?? 1 }
            : row.event === "restored" && row.restoreState !== null && row.restoreState >= 0
              ? { offerRevision: row.restoreState === 0 ? 1 : offer.revision }
              : {}),
      ...(includeOrder && row.orderNumber !== null ? { orderRef: row.orderNumber } : {}),
      ...(includeOrder && includeMoney && row.totalMinor !== null && row.currency
        ? { orderTotalMinor: row.totalMinor, orderCurrency: row.currency }
        : {}),
    })),
    nextCursor:
      rows.length > 10 && last
        ? JSON.stringify({ id: last.id, at: last.at, offerId: id, revision: offer.revision, ordersRevision })
        : null,
  };
}
