import { z } from "zod";
import { personalOfferInput } from "../../../src/shared/contracts/personal-offer";
import { ApiError } from "../../../src/shared/errors";
import { issuePersonalOffer } from "./issue";
import { notificationLabel } from "./notification";

export const selectionInput = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("ids"),
    ids: z
      .array(z.string().min(1).max(120))
      .min(1)
      .refine((ids) => new Set(ids).size === ids.length),
  }),
  z.strictObject({
    type: z.literal("all"),
    inactiveDays: z.number().int().positive().nullable(),
    query: z.string().trim().max(120).optional(),
    revision: z.string().optional(),
    filterDate: z.iso.date().optional(),
  }),
]);
export const batchInput = z
  .strictObject({ selection: selectionInput, offer: z.record(z.string(), z.unknown()) })
  .superRefine((input, ctx) => {
    const parsed = personalOfferInput.safeParse({ ...input.offer, recipientId: "batch" });
    if (!parsed.success || parsed.data.goal !== "next" || parsed.data.kind !== "automatic")
      ctx.addIssue({ code: "custom", message: "Проверьте условия групповой скидки" });
  });
export type BatchInput = z.infer<typeof batchInput>;

export function createBatch(storage: DurableObjectStorage, actor: string, input: BatchInput, cutoff: number | null) {
  if (input.selection.type === "all" && input.selection.revision !== undefined) {
    const revision = storage.sql
      .exec<{ value: string }>("SELECT value FROM settings WHERE key='seller_orders_revision'")
      .one().value;
    if (revision !== input.selection.revision)
      throw new ApiError("VERSION_CONFLICT", "Список покупателей изменился. Обновите выбор.");
  }
  const id = crypto.randomUUID();
  storage.sql.exec(
    "INSERT INTO personal_issue_batches(id,actor,terms,created_at) VALUES(?,?,?,?)",
    id,
    actor,
    JSON.stringify(input.offer),
    Date.now(),
  );
  if (input.selection.type === "ids") {
    const ids = input.selection.ids;
    const count = storage.sql
      .exec<{ n: number }>(
        `SELECT COUNT(*) AS n FROM customer_refs r WHERE r.id IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM orders WHERE customer=r.subject)`,
        JSON.stringify(ids),
      )
      .one().n;
    if (count !== ids.length) throw new ApiError("NOT_FOUND", "Покупатель не найден");
    storage.sql.exec(
      "INSERT INTO personal_issue_batch_items(batch_id,recipient_id,state) SELECT ?,value,'pending' FROM json_each(?)",
      id,
      JSON.stringify(ids),
    );
  } else {
    const q = (input.selection.query ?? "").trim().toLocaleLowerCase("ru");
    const digits = /^[+\d\s()-]+$/u.test(q) ? q.replace(/\D/gu, "") : "";
    if (q && ((digits && digits.length < 4) || (!digits && q.length < 2)))
      throw new ApiError("VALIDATION", "Введите минимум 2 буквы или 4 цифры");
    storage.sql.exec(
      `INSERT INTO personal_issue_batch_items(batch_id,recipient_id,state)
      SELECT ?,r.id,'pending' FROM customer_refs r WHERE EXISTS(SELECT 1 FROM orders WHERE customer=r.subject)
      AND (? IS NULL OR (r.subject LIKE 'telegram:%' AND (SELECT MAX(s.completed_at) FROM orders o JOIN sales_orders s ON s.number=o.number WHERE o.customer=r.subject AND o.status='completed')<?))
      AND (?='' OR CASE WHEN ?<>'' THEN instr(replace(replace(replace(replace(replace(COALESCE((SELECT i.phone FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.phone IS NOT NULL AND trim(i.phone)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1),''),'+',''),' ',''),'-',''),'(',''),')',''),?)>0 ELSE instr(COALESCE((SELECT i.name_key FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1),''),?)>0 END)`,
      id,
      cutoff,
      cutoff,
      q,
      digits,
      digits,
      q,
    );
  }
  return id;
}

export function processBatch(
  storage: DurableObjectStorage,
  id: string,
  actor: string,
  timeZone?: string,
  bot?: string,
) {
  const batch = storage.sql
    .exec<{ terms: string }>("SELECT terms FROM personal_issue_batches WHERE id=?", id)
    .toArray()[0];
  if (!batch) throw new ApiError("NOT_FOUND", "Партия не найдена");
  const items = storage.sql
    .exec<{ recipient: string }>(
      "SELECT recipient_id AS recipient FROM personal_issue_batch_items WHERE batch_id=? AND state='pending' ORDER BY recipient_id LIMIT 50",
      id,
    )
    .toArray();
  for (const item of items) {
    try {
      storage.transactionSync(() => {
        const input = personalOfferInput.parse({ ...JSON.parse(batch.terms), recipientId: item.recipient });
        const offer = issuePersonalOffer(storage, input, actor, timeZone, bot);
        storage.sql.exec(
          "UPDATE personal_issue_batch_items SET state='issued',offer_id=? WHERE batch_id=? AND recipient_id=? AND state='pending'",
          offer.id,
          id,
          item.recipient,
        );
      });
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Не удалось выдать предложение";
      storage.sql.exec(
        "UPDATE personal_issue_batch_items SET state='failed',error=? WHERE batch_id=? AND recipient_id=? AND state='pending'",
        message,
        id,
        item.recipient,
      );
    }
  }
  return batchResult(storage, id);
}

export function batchResult(storage: DurableObjectStorage, id: string) {
  const batch = storage.sql
    .exec<{ terms: string; currency: string }>(
      "SELECT terms,(SELECT currency FROM catalog_state WHERE id=1) AS currency FROM personal_issue_batches WHERE id=?",
      id,
    )
    .toArray()[0];
  if (!batch) throw new ApiError("NOT_FOUND", "Партия не найдена");
  const counts = storage.sql
    .exec<{ state: string; count: number }>(
      "SELECT state,COUNT(*) AS count FROM personal_issue_batch_items WHERE batch_id=? GROUP BY state",
      id,
    )
    .toArray();
  const count = (state: string) => counts.find((x) => x.state === state)?.count ?? 0;
  const failed = storage.sql
    .exec<{ recipientId: string; error: string }>(
      "SELECT recipient_id AS recipientId,error FROM personal_issue_batch_items WHERE batch_id=? AND state='failed' ORDER BY recipient_id LIMIT 50",
      id,
    )
    .toArray();
  return {
    id,
    offer: JSON.parse(batch.terms),
    currency: batch.currency,
    issued: count("issued"),
    failed: count("failed"),
    pending: count("pending"),
    total: count("issued") + count("failed") + count("pending"),
    errors: failed,
  };
}
export function batchItems(storage: DurableObjectStorage, id: string, after?: string) {
  if (!storage.sql.exec("SELECT 1 FROM personal_issue_batches WHERE id=?", id).toArray().length)
    throw new ApiError("NOT_FOUND", "Партия не найдена");
  const rows = storage.sql
    .exec<{
      recipientId: string;
      recipientName: string | null;
      state: string;
      offerId: string | null;
      error: string | null;
      notify: number;
      outcome: string | null;
      reason: string | null;
    }>(
      `SELECT b.recipient_id AS recipientId,b.state,b.offer_id AS offerId,b.error,l.notify_telegram AS notify,d.outcome,COALESCE(d.reason,l.notification_reason) AS reason,
        (SELECT i.name FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS recipientName
       FROM personal_issue_batch_items b LEFT JOIN customer_refs r ON r.id=b.recipient_id LEFT JOIN personal_offer_links l ON l.offer_id=b.offer_id LEFT JOIN workday_notice_delivery d ON d.event='promo:'||b.offer_id AND d.recipient=substr(l.customer,10)
       WHERE b.batch_id=? AND (? IS NULL OR b.recipient_id>?) ORDER BY b.recipient_id LIMIT 51`,
      id,
      after ?? null,
      after ?? null,
    )
    .toArray();
  return {
    items: rows.slice(0, 50).map((row) => ({
      ...row,
      notification: notificationLabel(!!row.notify, row.outcome, row.reason),
    })),
    nextCursor: rows.length > 50 ? rows[49].recipientId : null,
  };
}
