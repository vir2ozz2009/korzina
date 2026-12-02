import { featureStatement } from "../server/platform/features.ts";
import { flagOptions } from "./flag-options.ts";
import { applyMigrations, cf, databaseFor, query } from "./platform-cli.ts";

try {
  const { shop, key, enabled, local } = flagOptions(process.argv.slice(2));
  const database = databaseFor(local);
  applyMigrations(local);
  // SQL arguments stay in the protected batch file; a typo must fail instead of reporting success.
  const result = JSON.parse(
    cf(["d1", "raw", database.id, "--sql", "SELECT id FROM shops WHERE slug = ?", "--params", shop], local),
  );
  if (result[0]?.success !== true || result[0]?.results?.rows?.length !== 1) throw new Error("Магазин не найден");
  query([featureStatement(shop, key, enabled)], local);
  if (key === "favoriteProduct") {
    const url = new URL("/api/favorite-product/terms", local ? "http://localhost:5173" : "https://demo.korzina.app");
    url.searchParams.set("shop", shop);
    try {
      const refreshed = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!refreshed.ok) throw new Error(String(refreshed.status));
    } catch {
      if (!local) throw new Error("Флаг записан. Не удалось уведомить открытые корзины. Повторите команду.");
      console.warn("Флаг записан. Локальная витрина недоступна для уведомления открытых корзин.");
    }
  }
  console.log(JSON.stringify({ shop, key, enabled }));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Не удалось изменить флаг");
  process.exitCode = 1;
}
