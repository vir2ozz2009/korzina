import { writeFileSync } from "node:fs";
import { join } from "node:path";

export function writeReleaseSecrets(directory: string, env: Record<string, string | undefined>): string {
  const names = [
    "MEDIA_SIGNING_KEY",
    "BOOTSTRAP_TELEGRAM_CLIENT_ID",
    "ADDRESS_READ_TOKEN",
    "ENCRYPTION_KEY",
    "PLATFORM_ADMIN_TELEGRAM_IDS",
    "PLATFORM_BOT_TOKEN",
    "CLOUDFLARE_ANALYTICS_TOKEN",
  ];
  if (names.some((name) => !env[name])) throw new Error("Не настроены секреты стабильного выпуска");
  const file = join(directory, "secrets.json");
  writeFileSync(file, JSON.stringify(Object.fromEntries(names.map((name) => [name, env[name]]))), {
    mode: 0o600,
    flag: "wx",
  });
  return file;
}
