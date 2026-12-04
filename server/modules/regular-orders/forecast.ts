import { z } from "zod";
import type { RegularForecast } from "../../../src/shared/contracts/regular-orders";
import { calendarDate, shopDateTime, shopDayStart } from "../../../src/shared/datetime";

// One indexed range of current countdowns, one snapshot per buyer; no order-history scan.
export function regularForecast(storage: DurableObjectStorage, zone: string, now = Date.now(), cursor?: string) {
  const after = cursor
    ? z.tuple([z.number().int().nonnegative(), z.string().max(120), z.string().max(120)]).parse(JSON.parse(cursor))
    : null;
  const end = shopDayStart(calendarDate(shopDateTime(now, zone).date, 7), zone);
  const rows = storage.sql
    .exec<RegularForecast>(
      `WITH packs AS (
    SELECT s.customer,json_extract(j.value,'$.productId') AS productId,json_extract(j.value,'$.variantId') AS variantId,
      MAX(json_extract(j.value,'$.name')) AS name,MAX(json_extract(j.value,'$.unit')) AS unit,SUM(json_extract(j.value,'$.quantity')) AS quantity
    FROM regular_subscriptions s JOIN orders o ON o.number=s.last_order JOIN json_each(COALESCE(o.placed_snapshot,o.snapshot),'$.lines') j
    WHERE s.enabled=1 AND s.processed=0 AND s.due_at>? AND s.due_at<?
    GROUP BY s.customer,productId,variantId
  ), grouped AS (SELECT productId,variantId,MAX(name) AS name,MAX(unit) AS unit,SUM(quantity) AS quantity,COUNT(DISTINCT customer) AS buyers FROM packs GROUP BY productId,variantId)
    SELECT productId,variantId,name,unit,quantity,buyers FROM grouped
    ${after ? "WHERE quantity<? OR (quantity=? AND (productId,variantId)>(?,?))" : ""}
    ORDER BY quantity DESC,productId,variantId LIMIT 51`,
      now,
      end,
      ...(after ? [after[0], after[0], after[1], after[2]] : []),
    )
    .toArray();
  const last = rows[49];
  return {
    rows: rows.slice(0, 50),
    next: rows.length > 50 && last ? JSON.stringify([last.quantity, last.productId, last.variantId]) : null,
  };
}
