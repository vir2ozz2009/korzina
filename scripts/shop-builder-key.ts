import { createHash, randomBytes } from "node:crypto";
import { query } from "./platform-cli.ts";

// Выпускает новый ключ сборщика магазина (docs/shop-spec-prompt.md). В базе остаётся только хеш;
// прежний ключ перестаёт работать. --revoke отзывает ключ без выпуска нового.
const args = process.argv.slice(2);
const target = { local: args.includes("--local"), production: args.includes("--prod") };
const revoke = args.includes("--revoke");
const known = new Set(["--local", "--prod", "--revoke"]);
if (args.some((arg) => !known.has(arg)) || (target.local && target.production)) {
  console.error("Использование: npm run builder:key -- [--prod | --local] [--revoke]");
  process.exitCode = 1;
} else if (revoke) {
  query(
    [{ sql: "DELETE FROM platform_settings WHERE key='shop-builder-key-hash'", params: [] }],
    target.local,
    false,
    target.production,
  );
  console.log("Ключ сборщика отозван.");
} else {
  const key = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(key).digest("hex");
  query(
    [
      {
        sql: "INSERT INTO platform_settings(key,value) VALUES('shop-builder-key-hash',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        params: [hash],
      },
    ],
    target.local,
    false,
    target.production,
  );
  console.log("Новый ключ сборщика — сохраните его в секретах окружения агента как KORZINA_BUILDER_KEY:");
  console.log(key);
}
