import { exports } from "cloudflare:workers";
import { ApiError } from "../../../src/shared/errors";

export async function completeDraftAddress(database: D1Database, id: string) {
  const key = `address-pending:${id}`;
  const pending = await database
    .withSession("first-primary")
    .prepare("SELECT value FROM platform_settings WHERE key=?")
    .bind(key)
    .first<{ value: string }>();
  if (!pending) return;
  try {
    await exports.Shop.get(exports.Shop.idFromName(id)).launchReadiness(id);
    const response = await fetch(`https://${pending.value}.korzina.app/api/platform/address-health`, {
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("address unavailable");
    const result = await response.json<{ id?: string; environment?: string }>();
    if (result.id !== id || result.environment !== "production") throw new Error("wrong address target");
    await database.prepare("DELETE FROM platform_settings WHERE key=? AND value=?").bind(key, pending.value).run();
  } catch {
    throw new ApiError("AUTH_UNAVAILABLE", "Адрес ещё подготавливается. Повторите создание с теми же данными.");
  }
}
