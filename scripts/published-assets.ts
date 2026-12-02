export async function publishedAssetsReady(
  documentUrl: string,
  html: string,
  expectedRevision: string,
  deadline = Date.now() + 20_000,
) {
  const request = (path: string) =>
    fetch(new URL(path, documentUrl), {
      cache: "no-store",
      signal: AbortSignal.timeout(Math.max(1, Math.min(10_000, deadline - Date.now()))),
    });
  if (!/^[a-f0-9]{40}$/.test(expectedRevision)) return false;
  const manifest = await request(`/assets/manifest-${expectedRevision}.json`);
  if (!manifest.ok || !manifest.headers.get("Content-Type")?.includes("application/json")) {
    await manifest.body?.cancel();
    return false;
  }
  const data = (await manifest.json()) as { revision?: unknown; assets?: unknown };
  if (data.revision !== expectedRevision || !Array.isArray(data.assets)) return false;
  const assets: unknown[] = data.assets;
  if (
    !assets.length ||
    !assets.every((path): path is string => typeof path === "string" && /^\/assets\/[\w/-]+\.(?:js|css)$/.test(path))
  )
    return false;
  const entries = [...html.matchAll(/(?:src|href)="(\/assets\/[^"?]+\.(?:css|js))"/gu)].map((match) => match[1]);
  if (!entries.some((path) => path.endsWith(".js")) || !entries.every((path) => assets.includes(path))) return false;
  const status = await Promise.all(
    assets.map(async (path) => {
      const asset = await request(path);
      const type = asset.headers.get("Content-Type") ?? "";
      await asset.body?.cancel();
      return asset.ok && (path.endsWith(".css") ? type.startsWith("text/css") : /javascript|ecmascript/iu.test(type));
    }),
  );
  return status.every(Boolean);
}
