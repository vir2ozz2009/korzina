import { bindings, defineConfig, exports } from "cf/config";
import * as e2eWorker from "./e2e/worker" with { type: "cf-worker" };
import * as entrypoint from "./server/index" with { type: "cf-worker" };
import { environmentResources } from "./server/platform/config.ts";

export default defineConfig(({ mode, isPreview }) => {
  const production = mode === "production" && !isPreview;
  const resources = environmentResources(isPreview, production);
  return {
    accountId: "2dfac424ca4eaffa25ca82089bf82132",
    worker: {
      name: production ? "korzina-stable" : "korzina-demo",
      workersDev: false,
      previewUrls: true,
      entrypoint: mode === "e2e" && !isPreview ? (e2eWorker as typeof entrypoint) : entrypoint,
      exports: {
        Shop: exports.durableObject({ storage: "sqlite" }),
        RestoreShop: exports.durableObject({ storage: "sqlite" }),
      },
      env: {
        APP_ENV: bindings.text(isPreview ? "preview" : mode === "production" ? "production" : "demo"),
        LOCAL_E2E: bindings.text(mode === "e2e" && !isPreview ? "1" : "0"),
        ASSETS: bindings.assets(),
        PLATFORM: bindings.d1({ id: resources.database.id }),
        BACKUPS: bindings.r2({
          name: production ? "korzina-stable-backups" : `korzina-${isPreview ? "preview" : "demo"}-backups`,
        }),
        RESTORE_PLATFORM: bindings.d1({
          id: production
            ? (process.env.STABLE_RESTORE_D1_ID ?? "00000000-0000-0000-0000-000000000000")
            : isPreview
              ? "787c4ed6-f036-48f4-b1fc-af633b8365dd"
              : "41294749-81f0-428e-adf3-2a6ff215c73b",
        }),
        RESTORE_MEDIA: bindings.r2({
          name: `korzina-${production ? "stable" : isPreview ? "preview" : "demo"}-restore-media`,
        }),
        MEDIA: bindings.r2({ name: resources.media }),
        MEDIA_PUBLIC: bindings.r2({ name: resources.publicMedia }),
        IMAGES: bindings.images(),
        MEDIA_PUBLIC_URL: bindings.text(resources.publicOrigin),
        MEDIA_SIGNING_KEY: isPreview ? undefined : bindings.secret(),
        BOOTSTRAP_TELEGRAM_CLIENT_ID: production ? bindings.secret() : undefined,
        ADDRESS_READ_TOKEN: production ? bindings.secret() : undefined,
        ENCRYPTION_KEY: production ? bindings.secret() : undefined,
        PLATFORM_ADMIN_TELEGRAM_IDS: production ? bindings.secret() : undefined,
        PLATFORM_BOT_TOKEN: production ? bindings.secret() : undefined,
        CLOUDFLARE_ANALYTICS_TOKEN: production ? bindings.secret() : undefined,
      },
      compatibilityDate: "2026-11-16",
      compatibilityFlags: production ? ["global_fetch_strictly_public"] : [],
      domains: isPreview ? [] : [production ? "console.korzina.app" : "demo.korzina.app"],
      triggers: production
        ? [
            { type: "scheduled", schedule: "0 1 * * *" },
            { type: "scheduled", schedule: "15 3 * * *" },
          ]
        : [],
      observability: {
        enabled: true,
        logs: { enabled: true, headSamplingRate: 1, invocationLogs: false },
        traces: { enabled: true, headSamplingRate: 0.01 },
      },
      assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/*", "!/assets/*", "!/brand/*"],
      },
    },
  };
});
