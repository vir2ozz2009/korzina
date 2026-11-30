const platformDatabase = {
  id: "82d6fc73-a04e-4014-bdb5-191b27caf6a5",
  name: "korzina-demo-platform",
};

const previewDatabase = {
  id: "f5a9d22e-3e4f-4cd2-b119-f74b8e69791f",
  name: "korzina-preview-platform",
};

export function environmentResources(preview: boolean, production = false) {
  if (preview && production) throw new Error("Preview и prod несовместимы");
  if (production)
    return {
      database: {
        id: process.env.STABLE_PLATFORM_D1_ID ?? "00000000-0000-0000-0000-000000000000",
        name: "korzina-stable-platform",
      },
      media: "korzina-stable-media",
      publicMedia: "korzina-stable-media-public",
      publicOrigin: "https://media-stable.korzina.app",
    };
  return preview
    ? {
        database: previewDatabase,
        media: "korzina-preview-media",
        publicMedia: "korzina-preview-media-public",
        publicOrigin: "https://pub-6f55bd0488f24a7982d5df51dd124113.r2.dev",
      }
    : {
        database: platformDatabase,
        media: "korzina-demo-media",
        publicMedia: "korzina-demo-media-public",
        publicOrigin: "https://media.demo.korzina.app",
      };
}

export function stableD1Ids(env: Record<string, string | undefined> = process.env) {
  const platform = env.STABLE_PLATFORM_D1_ID ?? "";
  const restore = env.STABLE_RESTORE_D1_ID ?? "";
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
  const reserved = new Set([
    "00000000-0000-0000-0000-000000000000",
    platformDatabase.id,
    previewDatabase.id,
    "41294749-81f0-428e-adf3-2a6ff215c73b",
    "787c4ed6-f036-48f4-b1fc-af633b8365dd",
    "0746757c-0851-4d21-ba7f-34ae00360062",
    "d2d162e4-a77d-4ab0-b264-d0d8bb1a7d18",
  ]);
  if (
    !uuid.test(platform) ||
    !uuid.test(restore) ||
    platform === restore ||
    reserved.has(platform) ||
    reserved.has(restore)
  )
    throw new Error("Укажите два отдельных ID новых стабильных D1 без доступа к demo и старому prod");
  return { platform, restore };
}
