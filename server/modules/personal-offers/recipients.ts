import { z } from "zod";
import { ApiError } from "../../../src/shared/errors";

const cursorInput = z.object({ revision: z.string(), query: z.string(), last: z.number(), id: z.string() });
export function recipients(storage: DurableObjectStorage, query: string, cursor?: string) {
  const q = query.trim().toLocaleLowerCase("ru");
  const digits = /^[+\d\s()-]+$/u.test(q) ? q.replace(/\D/gu, "") : "";
  if (q && ((digits && digits.length < 4) || (!digits && q.length < 2)))
    throw new ApiError("VALIDATION", "Введите минимум 2 буквы или 4 цифры");
  const revision = storage.sql
    .exec<{ rev: string }>("SELECT value AS rev FROM settings WHERE key='seller_orders_revision'")
    .one().rev;
  let after: z.infer<typeof cursorInput> | undefined;
  if (cursor)
    try {
      after = cursorInput.parse(JSON.parse(cursor));
      if (after.revision !== revision || after.query !== q) throw new Error();
    } catch {
      throw new ApiError("VERSION_CONFLICT", "Список обновился");
    }
  const rows = storage.sql
    .exec<{ id: string; name: string | null; phone: string | null; last: number }>(
      `WITH people AS (SELECT r.id,
   (SELECT MAX(o.created_at) FROM orders o WHERE o.customer=r.subject) AS last,
   (SELECT i.name FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS name,
   (SELECT i.name_key FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS name_key,
   (SELECT i.phone FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.phone IS NOT NULL AND trim(i.phone)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS phone
   FROM customer_refs r WHERE r.subject LIKE 'telegram:%')
   SELECT id,name,phone,last FROM people WHERE last IS NOT NULL AND (?='' OR CASE WHEN ?<>'' THEN instr(replace(replace(replace(replace(replace(COALESCE(phone,''),'+',''),' ',''),'-',''),'(',''),')',''),?)>0 ELSE instr(COALESCE(name_key,''),?)>0 END)
   AND (? IS NULL OR last<? OR (last=? AND id>?)) ORDER BY last DESC,id LIMIT 11`,
      q,
      digits,
      digits,
      q,
      after?.last ?? null,
      after?.last ?? null,
      after?.last ?? null,
      after?.id ?? "",
    )
    .toArray();
  const last = rows[9];
  return {
    items: rows.slice(0, 10).map((row) => ({
      id: row.id,
      displayName: row.name ?? "Покупатель без имени",
      phone: row.phone,
      lastOrderAt: row.last,
    })),
    nextCursor: rows.length > 10 && last ? JSON.stringify({ revision, query: q, last: last.last, id: last.id }) : null,
    revision,
  };
}
