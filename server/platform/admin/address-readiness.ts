import { exports } from "cloudflare:workers";
import { ApiError } from "../../../src/shared/errors";

export async function prepareAddressChange(database: D1Database, id: string, version: number, slug: string) {
  const key = `address-change-pending:${id}`;
  const host = `${slug}.korzina.app`;
  await database.batch([
    database
      .prepare(`DELETE FROM domains WHERE shop_id=? AND host=(SELECT value || '.korzina.app' FROM platform_settings WHERE key=? AND value<>?)
        AND host<>(SELECT slug || '.korzina.app' FROM shops WHERE id=?)
        AND EXISTS (SELECT 1 FROM shops WHERE id=? AND version=? AND status='draft')`)
      .bind(id, key, slug, id, id, version),
    database
      .prepare(
        "INSERT INTO platform_settings(key,value) SELECT ?,? WHERE EXISTS (SELECT 1 FROM shops WHERE id=? AND version=? AND status='draft') ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      )
      .bind(key, slug, id, version),
    database
      .prepare(
        "INSERT INTO domains(host,shop_id) SELECT ?,? WHERE EXISTS (SELECT 1 FROM platform_settings WHERE key=? AND value=?) ON CONFLICT(host) DO NOTHING",
      )
      .bind(host, id, key, slug),
  ]);
  const reserved = await database
    .withSession("first-primary")
    .prepare("SELECT d.shop_id AS id FROM domains d JOIN platform_settings p ON p.key=? AND p.value=? WHERE d.host=?")
    .bind(key, slug, host)
    .first<{ id: string }>();
  if (reserved?.id !== id) {
    await database
      .prepare(
        "DELETE FROM platform_settings WHERE key=? AND value=? AND NOT EXISTS (SELECT 1 FROM domains WHERE host=? AND shop_id=?)",
      )
      .bind(key, slug, host, id)
      .run();
    throw new ApiError("SLUG_TAKEN", "Адрес занят или уже подготавливается другая смена");
  }
  await verifyAddress(id, slug);
}

async function verifyAddress(id: string, slug: string) {
  try {
    await exports.Shop.get(exports.Shop.idFromName(id)).launchReadiness(id);
    const response = await fetch(`https://${slug}.korzina.app/api/platform/address-health`, {
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("address unavailable");
    const result = await response.json<{ id?: string; environment?: string }>();
    if (result.id !== id || result.environment !== "production") throw new Error("wrong address target");
  } catch {
    throw new ApiError("AUTH_UNAVAILABLE", "Адрес ещё подготавливается. Повторите с теми же данными.");
  }
}

export async function completeDraftAddress(database: D1Database, id: string) {
  const key = `address-pending:${id}`;
  const pending = await database
    .withSession("first-primary")
    .prepare("SELECT value FROM platform_settings WHERE key=?")
    .bind(key)
    .first<{ value: string }>();
  if (!pending) return;
  await verifyAddress(id, pending.value);
  await database.prepare("DELETE FROM platform_settings WHERE key=? AND value=?").bind(key, pending.value).run();
}
