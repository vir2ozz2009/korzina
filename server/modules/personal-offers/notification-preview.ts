import { calendarDate, defaultShopTimeZone, shopDateTime, shopDayStart } from "../../../src/shared/datetime";
import { staffBot } from "../../platform/team/bot";
import type { ShopEnv } from "../../shop/env";
import type { BatchInput } from "./batch";
import { promoReasons } from "./notification";
export async function notificationPreview(env: ShopEnv["Bindings"], selection: BatchInput["selection"]) {
  const bot = await staffBot(env.platform, env.shop.id),
    zone = env.timeZone ?? defaultShopTimeZone;
  const cutoff =
    selection.type === "all" && selection.inactiveDays !== null
      ? shopDayStart(
          calendarDate(shopDateTime(Date.now(), zone).date, -Math.min(2_000_000, selection.inactiveDays)),
          zone,
        )
      : null;
  const ids = selection.type === "ids" ? JSON.stringify(selection.ids) : null,
    q = selection.type === "all" ? (selection.query ?? "").trim().toLocaleLowerCase("ru") : "";
  const digits = /^[+\d\s()-]+$/u.test(q) ? q.replace(/\D/gu, "") : "";
  const counts = env.storage.sql
    .exec<{ reason: number; count: number }>(
      `WITH selected AS (
 SELECT r.subject,
 (SELECT i.name_key FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS name,
 (SELECT i.phone FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.phone IS NOT NULL AND trim(i.phone)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS phone
 FROM customer_refs r WHERE (? IS NULL OR r.id IN (SELECT value FROM json_each(?))) AND EXISTS(SELECT 1 FROM orders WHERE customer=r.subject)
 AND (? IS NULL OR (SELECT MAX(s.completed_at) FROM orders o JOIN sales_orders s ON s.number=o.number WHERE o.customer=r.subject AND o.status='completed')<?)
 ), eligible AS (SELECT CASE WHEN p.enabled=0 THEN 0 WHEN subject NOT LIKE 'telegram:%' THEN 1 WHEN ? IS NULL OR c.available=0 THEN 2 WHEN c.available IS NULL THEN 3 ELSE 4 END AS reason
 FROM selected LEFT JOIN promo_preferences p ON p.customer=subject LEFT JOIN notification_channels c ON c.customer=subject AND c.bot=?
 WHERE ?='' OR CASE WHEN ?<>'' THEN instr(replace(replace(replace(replace(replace(COALESCE(phone,''),'+',''),' ',''),'-',''),'(',''),')',''),?)>0 ELSE instr(COALESCE(name,''),?)>0 END)
 SELECT reason,COUNT(*) AS count FROM eligible GROUP BY reason`,
      ids,
      ids,
      cutoff,
      cutoff,
      bot?.id ?? null,
      bot?.id ?? null,
      q,
      digits,
      digits,
      q,
    )
    .toArray();
  return {
    total: counts.reduce((n, r) => n + r.count, 0),
    eligible: counts.find((r) => r.reason === 4)?.count ?? 0,
    reasons: promoReasons
      .map((label, i) => ({ label, count: counts.find((r) => r.reason === i)?.count ?? 0 }))
      .filter((r) => r.count > 0),
  };
}
