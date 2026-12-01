import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { writeReleaseSecrets } from "./release-secrets";

it("requires all stable secrets and writes them only to a private temporary file", () => {
  const dir = mkdtempSync(join(tmpdir(), "release-secrets-"));
  try {
    expect(() => writeReleaseSecrets(dir, {})).toThrow();
    const env = {
      MEDIA_SIGNING_KEY: "private-one",
      BOOTSTRAP_TELEGRAM_CLIENT_ID: "123",
      ADDRESS_READ_TOKEN: "private-two",
      ENCRYPTION_KEY: "private-three",
      PLATFORM_ADMIN_TELEGRAM_IDS: "456",
      PLATFORM_BOT_TOKEN: "test-platform-bot",
      CLOUDFLARE_ANALYTICS_TOKEN: "test-account-analytics",
    };
    const file = writeReleaseSecrets(dir, env);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(env);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
