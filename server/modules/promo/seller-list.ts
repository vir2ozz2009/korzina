import type { z } from "zod";
import type { promoListInput } from "../../../src/shared/contracts/promo";
import { ApiError } from "../../../src/shared/errors";
import { type OfferRow, offerOf } from "./offers";
import { netSavings } from "./result-sql";

const summary = `(SELECT COUNT(*) FROM promo_uses u WHERE u.offer_id=p.id AND u.released_at IS NULL) used,
  (SELECT COUNT(*) FROM promo_uses u JOIN orders o ON o.number=u.order_number WHERE u.offer_id=p.id AND o.status='completed' AND u.amount_minor>0) orders,
  COALESCE((SELECT SUM(${netSavings}) FROM promo_uses u JOIN orders o ON o.number=u.order_number WHERE u.offer_id=p.id AND o.status='completed' AND u.amount_minor>0),0) savings`;

export function listOffers(storage: DurableObjectStorage, input: z.infer<typeof promoListInput>, now = Date.now()) {
  const query = (input.customerQuery ?? "").trim().toLocaleLowerCase("ru");
  const digits = /^[+\d\s()-]+$/u.test(query) ? query.replace(/\D/gu, "") : "";
  if (query && ((digits && digits.length < 4) || (!digits && query.length < 2)))
    throw new ApiError("VALIDATION", "Введите минимум 2 буквы или 4 цифры");
  const status = `CASE WHEN state='disabled' THEN 'disabled' WHEN state='draft' THEN 'draft'
    WHEN l.goal='next' AND EXISTS(SELECT 1 FROM promo_uses u WHERE u.offer_id=promo_offers.id AND u.released_at IS NULL) THEN 'ended'
    WHEN ends_at<=? THEN 'ended' WHEN starts_at>? THEN 'scheduled' ELSE 'active' END`;
  const rows = storage.sql
    .exec<OfferRow>(
      `WITH filtered AS (SELECT promo_offers.*, l.goal AS personal_goal, r.id AS recipient_id,
      (SELECT i.name FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS recipient_name,
      (SELECT i.name_key FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS recipient_name_key,
      (SELECT i.phone FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.phone IS NOT NULL AND trim(i.phone)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS recipient_phone,
      ${status} AS status,
      CASE WHEN l.goal IS NULL THEN NULL WHEN state='disabled' THEN 'revoked'
        WHEN ends_at<=? THEN 'expired'
        WHEN l.goal='next' AND EXISTS(SELECT 1 FROM promo_uses u WHERE u.offer_id=promo_offers.id AND u.released_at IS NULL) THEN 'used'
        ELSE 'active' END AS personal_status FROM promo_offers LEFT JOIN personal_offer_links l ON l.offer_id=promo_offers.id LEFT JOIN customer_refs r ON r.subject=l.customer)
     SELECT p.*, ${summary} FROM filtered p
     WHERE (? IS NULL OR status=? OR personal_status=?) AND (? IS NULL OR (?='personal' AND personal_goal IS NOT NULL) OR (?<>'personal' AND personal_goal IS NULL AND kind=?)) AND (? IS NULL OR recipient_id=?)
     AND (?='' OR CASE WHEN ?<>'' THEN instr(replace(replace(replace(replace(replace(coalesce(recipient_phone,''),'+',''),' ',''),'-',''),'(',''),')',''),?)>0 ELSE instr(coalesce(recipient_name_key,''),?)>0 END)
     ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'scheduled' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END,
     CASE WHEN status='scheduled' THEN starts_at END, updated_at DESC,id LIMIT 31 OFFSET ?`,
      now,
      now,
      now,
      input.status ?? null,
      input.status ?? null,
      input.status ?? null,
      input.kind ?? null,
      input.kind ?? null,
      input.kind ?? null,
      input.kind ?? null,
      input.customerId ?? null,
      input.customerId ?? null,
      query,
      digits,
      digits,
      query,
      input.offset,
    )
    .toArray();
  const currency = storage.sql
    .exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1")
    .one().currency;
  return {
    offers: rows.slice(0, 30).map((row) => offerOf(row, now)),
    currency,
    nextOffset: rows.length > 30 ? input.offset + 30 : null,
  };
}
