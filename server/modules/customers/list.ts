import { calendarDate, defaultShopTimeZone, shopDateTime, shopDayStart } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import type { ShopEnv } from "../../shop/env";
import { ensureSalesProjection } from "../seller-sales/projection";

export function customerList(env: ShopEnv["Bindings"], params: (key: string) => string | undefined, minimal = false) {
  const q = (params("query") ?? "").trim().toLocaleLowerCase("ru");
  const digits = /^[+\d\s()-]+$/u.test(q) ? q.replace(/\D/gu, "") : "";
  if (q && ((digits && digits.length < 4) || (!digits && q.length < 2)))
    throw new ApiError("VALIDATION", "Введите минимум 2 буквы или 4 цифры");
  const storage = env.storage;
  const daysText = params("inactiveDays");
  const days = daysText === undefined ? null : Number(daysText);
  if (daysText !== undefined && (!/^[1-9]\d*$/u.test(daysText) || !Number.isSafeInteger(days)))
    throw new ApiError("VALIDATION", "Укажите целое число дней больше нуля");
  const zone = env.timeZone ?? defaultShopTimeZone;
  const today = shopDateTime(Date.now(), zone).date;
  if (days !== null) {
    const currency = storage.sql
      .exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1")
      .one().currency;
    ensureSalesProjection(storage, zone, currency);
  }
  const cutoff =
    days === null ? null : days > 2_000_000 ? Number.MIN_SAFE_INTEGER : shopDayStart(calendarDate(today, -days), zone);
  const revision = storage.sql
    .exec<{ rev: string }>("SELECT value AS rev FROM settings WHERE key='seller_orders_revision'")
    .one().rev;
  const cursor = params("cursor");
  let after:
    | { rev: string; q: string; shop: string; days: number | null; today: string; last: number; id: string }
    | undefined;
  if (cursor) {
    try {
      const value = JSON.parse(cursor);
      if (
        value.rev !== revision ||
        value.q !== q ||
        value.days !== days ||
        value.today !== today ||
        value.shop !== env.shop.id ||
        !Number.isSafeInteger(value.last) ||
        typeof value.id !== "string"
      )
        throw new Error();
      after = value;
    } catch {
      throw new ApiError("VERSION_CONFLICT", "Список обновился");
    }
  }
  const rows = storage.sql
    .exec<{
      id: string;
      name: string | null;
      phone: string | null;
      username: string | null;
      last: number;
      confirmed: number;
      inProgress: number;
      totalCount: number;
      eligibleCount: number;
    }>(
      `WITH customers AS (SELECT r.id,
        (SELECT i.name FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS name,
        (SELECT i.name_key FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS name_key,
        (SELECT i.phone FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.phone IS NOT NULL AND trim(i.phone)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS phone,
        (SELECT c.telegram_username FROM carts c WHERE c.customer=r.subject AND r.subject LIKE 'telegram:%') AS username,
        (SELECT MAX(o.created_at) FROM orders o WHERE o.customer=r.subject) AS last,
        ${minimal ? "0" : "(SELECT COUNT(*) FROM orders o WHERE o.customer=r.subject AND o.status IN ('placed','accepted','ready','handed'))"} AS inProgress,
        r.subject LIKE 'telegram:%' AS confirmed,
        (SELECT MAX(s.completed_at) FROM orders o JOIN sales_orders s ON s.number=o.number WHERE o.customer=r.subject AND o.status='completed') AS lastPurchase FROM customer_refs r)
        , filtered AS (SELECT id,name,phone,username,last,confirmed,inProgress,COUNT(*) OVER() AS totalCount,SUM(confirmed) OVER() AS eligibleCount FROM customers
        WHERE last IS NOT NULL AND (? IS NULL OR (confirmed=1 AND lastPurchase IS NOT NULL AND lastPurchase<?)) AND (?='' OR (CASE WHEN ?<>'' THEN instr(replace(replace(replace(replace(replace(coalesce(phone,''),'+',''),' ',''),'-',''),'(',''),')',''),?)>0 ELSE instr(coalesce(name_key,''),?)>0 END)))
        SELECT * FROM filtered WHERE (? IS NULL OR last<? OR (last=? AND id>?)) ORDER BY last DESC,id ASC LIMIT 11`,
      cutoff,
      cutoff,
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
    totalCount: rows[0]?.totalCount ?? 0,
    eligibleCount: rows[0]?.eligibleCount ?? 0,
    items: rows.slice(0, 10).map((row) => ({
      id: row.id,
      displayName: row.name ?? "Покупатель без имени",
      phone: row.phone,
      telegramUsername: row.username,
      confirmed: !!row.confirmed,
      inProgress: row.inProgress,
      lastOrderAt: new Date(row.last).toISOString(),
      revision,
    })),
    nextCursor:
      rows.length > 10 && last
        ? JSON.stringify({ rev: revision, q, shop: env.shop.id, days, today, last: last.last, id: last.id })
        : null,
    revision,
    asOf: new Date().toISOString(),
    filterDate: today,
  };
}
