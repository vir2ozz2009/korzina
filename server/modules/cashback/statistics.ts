import { z } from "zod";
import type { CashbackStatistics } from "../../../src/shared/contracts/cashback";
import { calendarDate, defaultShopTimeZone, shopDateTime, shopDayStart } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";

export const statisticsInput = z
  .object({
    from: z.iso.date().optional(),
    through: z.iso.date().optional(),
    all: z.literal("true").optional(),
  })
  .refine((v) =>
    v.all ? !v.from && !v.through : (!v.from && !v.through) || (!!v.from && !!v.through && v.from <= v.through),
  );

export function cashbackStatistics(
  storage: DurableObjectStorage,
  input: z.infer<typeof statisticsInput>,
  zone = defaultShopTimeZone,
  now = Date.now(),
): CashbackStatistics {
  const through = input.through ?? shopDateTime(now, zone).date;
  const from = input.from ?? calendarDate(through, -29);
  const start = input.all ? 0 : shopDayStart(from, zone);
  const end = input.all ? now + 1 : Math.min(shopDayStart(calendarDate(through, 1), zone), now + 1);
  const row = storage.sql
    .exec<{
      currency: string;
      balanceMinor: number;
      creditedMinor: number;
      spentMinor: number;
      customers: number;
      invalid: number;
    }>(
      `WITH accounts AS (
    SELECT COALESCE(SUM(available_minor + reserved_minor),0) balanceMinor,
      COUNT(CASE WHEN available_minor + reserved_minor > 0 THEN 1 END) customers,
      COUNT(CASE WHEN currency != (SELECT currency FROM catalog_state WHERE id=1) THEN 1 END) invalid
    FROM cashback_accounts
  ), events AS (
    SELECT COALESCE(SUM(CASE WHEN kind='credited' THEN amount_minor ELSE 0 END),0) creditedMinor,
      COALESCE(SUM(CASE WHEN kind='spent' THEN amount_minor ELSE 0 END),0) spentMinor,
      COUNT(CASE WHEN NOT EXISTS (SELECT 1 FROM cashback_accounts a WHERE a.customer=e.customer
        AND a.currency=(SELECT currency FROM catalog_state WHERE id=1)) THEN 1 END) invalid
    FROM cashback_events e WHERE created_at>=? AND created_at<?
  ) SELECT (SELECT currency FROM catalog_state WHERE id=1) currency,
    accounts.balanceMinor, accounts.customers, events.creditedMinor, events.spentMinor,
    accounts.invalid+events.invalid invalid FROM accounts,events`,
      start,
      end,
    )
    .one();
  if (
    row.invalid ||
    !row.currency ||
    [row.balanceMinor, row.creditedMinor, row.spentMinor, row.customers].some((n) => !Number.isSafeInteger(n) || n < 0)
  )
    throw new ApiError("INTERNAL", "Не удалось загрузить результаты");
  return {
    currency: row.currency,
    balanceMinor: row.balanceMinor,
    creditedMinor: row.creditedMinor,
    spentMinor: row.spentMinor,
    customers: row.customers,
    start,
    end,
    asOf: now,
  };
}
