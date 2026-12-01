const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type Deployment = { deployments?: Array<{ versions?: Array<{ version_id?: string; percentage?: number }> }> };
type Version = { id?: string; annotations?: { "workers/tag"?: string } };
export function activeVersion(input: unknown): string {
  const versions = (input as Deployment | null)?.deployments?.[0]?.versions;
  if (
    !Array.isArray(versions) ||
    versions.length !== 1 ||
    versions[0].percentage !== 100 ||
    !uuid.test(versions[0].version_id ?? "")
  )
    throw new Error("Не подтверждена единственная стабильная версия");
  return versions[0].version_id as string;
}
export function candidateVersion(input: unknown, sha: string, oldIds: string[]): string {
  if (!Array.isArray(input) || !/^[a-f0-9]{40}$/.test(sha)) throw new Error("Неверный список версий");
  const matches = (input as Version[]).filter(
    (v) => v.annotations?.["workers/tag"] === sha && v.id && !oldIds.includes(v.id),
  );
  if (matches.length !== 1 || !uuid.test(matches[0].id ?? ""))
    throw new Error("Невозможно однозначно определить новую версию");
  return matches[0].id as string;
}
export function releaseForVersion(input: unknown, expectedId: string): { sha: string; version: string } {
  const v = input as Version | null;
  const sha = v?.annotations?.["workers/tag"];
  if (!uuid.test(expectedId) || v?.id !== expectedId || !/^[a-f0-9]{40}$/.test(sha ?? ""))
    throw new Error("У стабильной версии нет проверенной ревизии");
  return { sha: sha as string, version: expectedId };
}
export function assertUploadedBindings(input: unknown, platform: string, restore: string, allowLegacy = false): void {
  type Binding = { name?: string; type?: string; text?: string; database_id?: string; bucket_name?: string };
  const data = input as { bindings?: Binding[]; exports?: Record<string, { type?: string; storage?: string }> } | null;
  const expected: Record<string, Partial<Binding>> = {
    APP_ENV: { type: "plain_text", text: "production" },
    LOCAL_E2E: { type: "plain_text", text: "0" },
    MEDIA_PUBLIC_URL: { type: "plain_text", text: "https://media-stable.korzina.app" },
    PLATFORM: { type: "d1", database_id: platform },
    RESTORE_PLATFORM: { type: "d1", database_id: restore },
    MEDIA: { type: "r2_bucket", bucket_name: "korzina-stable-media" },
    MEDIA_PUBLIC: { type: "r2_bucket", bucket_name: "korzina-stable-media-public" },
    BACKUPS: { type: "r2_bucket", bucket_name: "korzina-stable-backups" },
    RESTORE_MEDIA: { type: "r2_bucket", bucket_name: "korzina-stable-restore-media" },
    ASSETS: { type: "assets" },
    IMAGES: { type: "images" },
    MEDIA_SIGNING_KEY: { type: "secret_text" },
    BOOTSTRAP_TELEGRAM_CLIENT_ID: { type: "secret_text" },
    ADDRESS_READ_TOKEN: { type: "secret_text" },
    ENCRYPTION_KEY: { type: "secret_text" },
    PLATFORM_ADMIN_TELEGRAM_IDS: { type: "secret_text" },
    PLATFORM_BOT_TOKEN: { type: "secret_text" },
    CLOUDFLARE_ANALYTICS_TOKEN: { type: "secret_text" },
  };
  // Existing pre-monitoring releases remain valid as an initial baseline or rollback.
  // Newly uploaded candidates must declare both monitoring secrets.
  if (
    allowLegacy &&
    !data?.bindings?.some((binding) =>
      ["PLATFORM_BOT_TOKEN", "CLOUDFLARE_ANALYTICS_TOKEN"].includes(binding.name ?? ""),
    )
  ) {
    delete expected.PLATFORM_BOT_TOKEN;
    delete expected.CLOUDFLARE_ANALYTICS_TOKEN;
  }
  if (
    !Array.isArray(data?.bindings) ||
    data.bindings.length !== Object.keys(expected).length ||
    new Set(data.bindings.map((binding) => binding.name)).size !== data.bindings.length ||
    data.bindings.some(
      (binding) =>
        !binding.name ||
        !expected[binding.name] ||
        Object.entries(expected[binding.name]).some(([key, value]) => binding[key as keyof Binding] !== value),
    ) ||
    !data.exports ||
    Object.keys(data.exports).length !== 2 ||
    ["Shop", "RestoreShop"].some(
      (name) => data.exports?.[name]?.type !== "durable-object" || data.exports?.[name]?.storage !== "sqlite",
    )
  )
    throw new Error("Опубликованная версия подключает неверные ресурсы");
}
