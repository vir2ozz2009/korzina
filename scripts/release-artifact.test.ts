import { expect, it } from "vitest";
import { assertStableArtifact } from "./release-artifact";

const platform = "11111111-1111-4111-8111-111111111111";
const restore = "22222222-2222-4222-8222-222222222222";
const fixture = () => ({
  name: "korzina-stable",
  assets: { notFoundHandling: "single-page-application", runWorkerFirst: ["/*", "!/assets/*", "!/brand/*"] },
  workersDev: false,
  manifest: { type: "partial", mainModule: "index.js", modules: {} },
  domains: ["console.korzina.app"],
  compatibilityFlags: ["global_fetch_strictly_public"],
  triggers: [
    { type: "scheduled", schedule: "0 1 * * *" },
    { type: "scheduled", schedule: "15 3 * * *" },
  ],
  env: {
    APP_ENV: { value: "production" },
    LOCAL_E2E: { value: "0" },
    ASSETS: { type: "assets" },
    IMAGES: { type: "images" },
    MEDIA_SIGNING_KEY: { type: "secret" },
    BOOTSTRAP_TELEGRAM_CLIENT_ID: { type: "secret" },
    ADDRESS_READ_TOKEN: { type: "secret" },
    ENCRYPTION_KEY: { type: "secret" },
    PLATFORM_ADMIN_TELEGRAM_IDS: { type: "secret" },
    PLATFORM_BOT_TOKEN: { type: "secret" },
    CLOUDFLARE_ANALYTICS_TOKEN: { type: "secret" },
    PLATFORM: { id: platform },
    RESTORE_PLATFORM: { id: restore },
    MEDIA: { name: "korzina-stable-media" },
    MEDIA_PUBLIC: { name: "korzina-stable-media-public" },
    BACKUPS: { name: "korzina-stable-backups" },
    RESTORE_MEDIA: { name: "korzina-stable-restore-media" },
    MEDIA_PUBLIC_URL: { value: "https://media-stable.korzina.app" },
  },
  exports: {
    Shop: { type: "durable-object", storage: "sqlite" },
    RestoreShop: { type: "durable-object", storage: "sqlite" },
  },
});
it("артефакт стабильной версии не подключает demo или старый prod", () => {
  expect(() => assertStableArtifact(fixture(), platform, restore)).not.toThrow();
  const wrong = fixture();
  wrong.env.BACKUPS.name = "korzina-demo-backups";
  expect(() => assertStableArtifact(wrong, platform, restore)).toThrow();
  wrong.env.BACKUPS.name = "korzina-stable-backups";
  wrong.env.RESTORE_PLATFORM.id = platform;
  expect(() => assertStableArtifact(wrong, platform, restore)).toThrow();
});
it("отклоняет дополнительные незаявленные привязки", () => {
  const base = fixture();
  const wrong = { ...base, env: { ...base.env, DEMO: { name: "korzina-demo-media" } } };
  expect(() => assertStableArtifact(wrong, platform, restore)).toThrow();
});

it("требует отдельные секреты стабильного контура", () => {
  const bad = fixture();
  bad.env.ENCRYPTION_KEY.type = "text";
  expect(() => assertStableArtifact(bad, platform, restore)).toThrow();
});

it("rejects artifact paths that escape the approved build and workers.dev", () => {
  const wrong = fixture();
  wrong.manifest.mainModule = "../../private";
  expect(() => assertStableArtifact(wrong, platform, restore)).toThrow();
  const exposed = fixture();
  exposed.workersDev = true;
  expect(() => assertStableArtifact(exposed, platform, restore)).toThrow();
  expect(() =>
    assertStableArtifact({ ...fixture(), unsafeExtra: { path: "../../private" } }, platform, restore),
  ).toThrow();
  expect(() =>
    assertStableArtifact(
      { ...fixture(), assets: { ...fixture().assets, directory: "../../private" } },
      platform,
      restore,
    ),
  ).toThrow();
});

it("requires the independent freshness cron and private monitoring secrets", () => {
  const bad = fixture();
  bad.triggers.pop();
  expect(() => assertStableArtifact(bad, platform, restore)).toThrow();
  const untyped = fixture();
  untyped.env.CLOUDFLARE_ANALYTICS_TOKEN.type = "text";
  expect(() => assertStableArtifact(untyped, platform, restore)).toThrow();
});
