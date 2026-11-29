import { z } from "zod";
import { calendarDate, defaultShopTimeZone, shopDateTime, shopDayStart } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import type { ShopEnv } from "../../shop/env";
import { ensureSalesProjection } from "../seller-sales/projection";
import { selectionInput } from "./batch";

export const exampleRecipientInput = z.strictObject({ selection: selectionInput });
export function exampleRecipient(env: ShopEnv["Bindings"], selection: z.infer<typeof selectionInput>) {
  if (!env.features.promotions) throw new ApiError("FEATURE_DISABLED", "Акции выключены");
  const zone = env.timeZone ?? defaultShopTimeZone;
  const today = shopDateTime(Date.now(), zone).date;
  let cutoff: number | null = null;
  let q = "";
  if (selection.type === "all") {
    const revision = env.storage.sql
      .exec<{ value: string }>("SELECT value FROM settings WHERE key='seller_orders_revision'")
      .one().value;
    if (
      (selection.revision !== undefined && selection.revision !== revision) ||
      (selection.filterDate && selection.filterDate !== today)
    )
      throw new ApiError("VERSION_CONFLICT", "Список покупателей изменился. Обновите выбор.");
    q = (selection.query ?? "").trim().toLocaleLowerCase("ru");
    if (selection.inactiveDays !== null) {
      const currency = env.storage.sql
        .exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1")
        .one().currency;
      ensureSalesProjection(env.storage, zone, currency);
      cutoff =
        selection.inactiveDays > 2_000_000
          ? Number.MIN_SAFE_INTEGER
          : shopDayStart(calendarDate(today, -selection.inactiveDays), zone);
    }
  }
  const digits = /^[+\d\s()-]+$/u.test(q) ? q.replace(/\D/gu, "") : "";
  if (q && ((digits && digits.length < 4) || (!digits && q.length < 2)))
    throw new ApiError("VALIDATION", "Введите минимум 2 буквы или 4 цифры");
  const ids = selection.type === "ids" ? JSON.stringify(selection.ids) : null;
  const row = env.storage.sql
    .exec<{ id: string; name: string | null }>(
      `WITH customers AS (SELECT r.id,
      (SELECT MAX(o.created_at) FROM orders o WHERE o.customer=r.subject) AS last,
      (SELECT i.name FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS name,
      (SELECT i.name_key FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS name_key,
      (SELECT i.phone FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.phone IS NOT NULL AND trim(i.phone)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS phone,
      (SELECT MAX(s.completed_at) FROM orders o JOIN sales_orders s ON s.number=o.number WHERE o.customer=r.subject AND o.status='completed') AS lastPurchase
      FROM customer_refs r WHERE r.subject LIKE 'telegram:%' AND (? IS NULL OR r.id IN (SELECT value FROM json_each(?))))
      SELECT id,name FROM customers WHERE last IS NOT NULL AND (? IS NULL OR (lastPurchase IS NOT NULL AND lastPurchase<?))
      AND (?='' OR CASE WHEN ?<>'' THEN instr(replace(replace(replace(replace(replace(coalesce(phone,''),'+',''),' ',''),'-',''),'(',''),')',''),?)>0 ELSE instr(coalesce(name_key,''),?)>0 END)
      ORDER BY last DESC,id ASC LIMIT 1`,
      ids,
      ids,
      cutoff,
      cutoff,
      q,
      digits,
      digits,
      q,
    )
    .toArray()[0];
  return { recipient: row ? { id: row.id, displayName: row.name ?? "Покупатель без имени" } : null };
}
