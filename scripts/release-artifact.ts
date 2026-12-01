type Binding = { type?: string; id?: string; name?: string; value?: string };
type Artifact = {
  name?: string;
  assets?: { notFoundHandling?: string; runWorkerFirst?: string[] };
  domains?: string[];
  compatibilityFlags?: string[];
  workersDev?: boolean;
  manifest?: { type?: string; mainModule?: string; modules?: Record<string, unknown> };
  triggers?: Array<{ type?: string; schedule?: string }>;
  env?: Record<string, Binding>;
  exports?: Record<string, { type?: string; storage?: string }>;
};
export function assertStableArtifact(input: unknown, platform: string, restore: string): void {
  const artifact = input as Artifact | null;
  const env = artifact?.env;
  const classes = artifact?.exports;
  const allowedFields = new Set([
    "name",
    "compatibilityDate",
    "compatibilityFlags",
    "assets",
    "domains",
    "triggers",
    "observability",
    "workersDev",
    "previewUrls",
    "env",
    "exports",
    "manifest",
  ]);
  const allowedBindings = new Set([
    "APP_ENV",
    "LOCAL_E2E",
    "ASSETS",
    "PLATFORM",
    "BACKUPS",
    "RESTORE_PLATFORM",
    "RESTORE_MEDIA",
    "MEDIA",
    "MEDIA_PUBLIC",
    "IMAGES",
    "MEDIA_PUBLIC_URL",
    "MEDIA_SIGNING_KEY",
    "BOOTSTRAP_TELEGRAM_CLIENT_ID",
    "ADDRESS_READ_TOKEN",
    "ENCRYPTION_KEY",
    "PLATFORM_ADMIN_TELEGRAM_IDS",
    "PLATFORM_BOT_TOKEN",
    "CLOUDFLARE_ANALYTICS_TOKEN",
  ]);
  if (
    artifact?.name !== "korzina-stable" ||
    Object.keys(artifact).some((key) => !allowedFields.has(key)) ||
    !artifact.assets ||
    Object.keys(artifact.assets).some((key) => !["notFoundHandling", "runWorkerFirst"].includes(key)) ||
    artifact.assets.notFoundHandling !== "single-page-application" ||
    JSON.stringify(artifact.assets.runWorkerFirst) !== JSON.stringify(["/*", "!/assets/*", "!/brand/*"]) ||
    artifact.workersDev !== false ||
    artifact.manifest?.type !== "partial" ||
    artifact.manifest.mainModule !== "index.js" ||
    !artifact.manifest.modules ||
    Object.keys(artifact.manifest.modules).length !== 0 ||
    JSON.stringify(artifact.domains) !== JSON.stringify(["console.korzina.app"]) ||
    !artifact.compatibilityFlags?.includes("global_fetch_strictly_public") ||
    JSON.stringify(artifact.triggers) !==
      JSON.stringify([
        { type: "scheduled", schedule: "0 1 * * *" },
        { type: "scheduled", schedule: "15 3 * * *" },
      ]) ||
    env?.APP_ENV?.value !== "production" ||
    env.LOCAL_E2E?.value !== "0" ||
    env.ASSETS?.type !== "assets" ||
    env.IMAGES?.type !== "images" ||
    env.MEDIA_SIGNING_KEY?.type !== "secret" ||
    env.BOOTSTRAP_TELEGRAM_CLIENT_ID?.type !== "secret" ||
    env.ADDRESS_READ_TOKEN?.type !== "secret" ||
    env.ENCRYPTION_KEY?.type !== "secret" ||
    env.PLATFORM_ADMIN_TELEGRAM_IDS?.type !== "secret" ||
    env.PLATFORM_BOT_TOKEN?.type !== "secret" ||
    env.CLOUDFLARE_ANALYTICS_TOKEN?.type !== "secret" ||
    Object.keys(env).some((key) => !allowedBindings.has(key)) ||
    env.PLATFORM?.id !== platform ||
    env.RESTORE_PLATFORM?.id !== restore ||
    env.MEDIA?.name !== "korzina-stable-media" ||
    env.MEDIA_PUBLIC?.name !== "korzina-stable-media-public" ||
    env.BACKUPS?.name !== "korzina-stable-backups" ||
    env.RESTORE_MEDIA?.name !== "korzina-stable-restore-media" ||
    env.MEDIA_PUBLIC_URL?.value !== "https://media-stable.korzina.app" ||
    classes?.Shop?.type !== "durable-object" ||
    classes.Shop.storage !== "sqlite" ||
    classes.RestoreShop?.type !== "durable-object" ||
    classes.RestoreShop.storage !== "sqlite" ||
    Object.keys(classes).length !== 2
  )
    throw new Error("Сборка не соответствует ресурсам стабильного выпуска");
}
