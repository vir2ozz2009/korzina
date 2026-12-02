import { sql } from "drizzle-orm";
import type { DrizzleSqliteDODatabase } from "drizzle-orm/durable-sqlite";
import type { StoreProfile } from "../../src/shared/contracts/seller-shop-profile";
import { normalizeTheme } from "../../src/shared/theme-presets";
import { shopTimeZoneSql } from "./time-zone";

type SettingsProfile = Omit<StoreProfile, "name" | "timeZone" | "logo"> & {
  logo: (NonNullable<StoreProfile["logo"]> & { src: string }) | null;
};
export function readPublicSettings(db: DrizzleSqliteDODatabase, favoriteProduct = false, resetRevision = 0) {
  const row = db.get<{
    favoritePublished: number;
    name: string | null;
    theme: string | null;
    timeZone: string;
    profile: string | null;
    fulfillment: string | null;
  }>(sql`
    SELECT ${
      favoriteProduct
        ? sql`EXISTS(SELECT 1 FROM settings WHERE key='favorite_product_program' AND json_extract(value,'$.status')='active'
       AND COALESCE(json_extract(value,'$.activatedAtReset'),0)=${resetRevision})`
        : sql`0`
    } AS favoritePublished,
      (SELECT value FROM settings WHERE key='display_name') AS name,
      (SELECT value FROM settings WHERE key='theme') AS theme,
      (SELECT value FROM settings WHERE key='store_profile') AS profile,
      (SELECT value FROM settings WHERE key='fulfillment') AS fulfillment,
      ${sql.raw(shopTimeZoneSql)} AS timeZone
  `);
  let theme: unknown;
  try {
    theme = JSON.parse(row.theme ?? "null");
  } catch {
    theme = null;
  }
  const profile = row.profile ? (JSON.parse(row.profile) as SettingsProfile) : undefined;
  return {
    favoriteProductPublished: !!row.favoritePublished || undefined,
    name: row.name,
    profile,
    fulfillment: row.fulfillment,
    theme: normalizeTheme(theme),
    timeZone: row.timeZone,
  };
}
