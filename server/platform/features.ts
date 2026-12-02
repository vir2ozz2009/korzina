import { type FeatureState, resolveFeatures } from "../../src/shared/flags.ts";
import type { SqlStatement } from "./create-shop.ts";

export const featureQuery =
  "SELECT key, enabled, reset_revision AS resetRevision FROM feature_overrides WHERE shop_id = ?";

export async function readFeatureSnapshot(database: D1Database, shopId: string) {
  // F6: only the Worker context caches this public snapshot, for at most 30 seconds.
  const rows = await database
    .withSession("first-primary")
    .prepare(featureQuery)
    .bind(shopId)
    .all<{ key: string; enabled: number; resetRevision: number }>();
  return {
    features: resolveFeatures(rows.results.map((row) => ({ key: row.key, enabled: row.enabled === 1 }))),
    favoriteProductReset: rows.results.find((row) => row.key === "favoriteProduct")?.resetRevision || undefined,
  };
}

export async function readFeatures(database: D1Database, shopId: string): Promise<FeatureState> {
  return (await readFeatureSnapshot(database, shopId)).features;
}

export function featureStatement(slug: string, key: string, enabled: boolean): SqlStatement {
  return {
    sql: `INSERT INTO feature_overrides (shop_id, key, enabled)
      SELECT id, ?, ? FROM shops WHERE slug = ?
      ON CONFLICT(shop_id, key) DO UPDATE SET enabled = excluded.enabled
      WHERE feature_overrides.enabled != excluded.enabled`,
    params: [key, enabled ? 1 : 0, slug],
  };
}
