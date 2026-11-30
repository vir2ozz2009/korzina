export async function protectedHttpSnapshot(baseline: string, transport: typeof fetch = fetch) {
  const { traces } = JSON.parse(baseline) as { traces: Array<{ host: string }> };
  const results = [];
  for (const { host } of traces) {
    if (host.includes("*")) continue;
    if (!/^(?:[a-z0-9-]+\.)+korzina\.app$/.test(host)) throw new Error("Неверный защищённый host");
    const response = await transport(`https://${host}/`, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
    if (response.status >= 500) throw new Error(`Защищённый HTTPS не готов: ${host}`);
    const location = response.headers.get("location");
    const redirect = location ? new URL(location, `https://${host}/`) : null;
    results.push({
      host,
      status: response.status,
      contentType: response.headers.get("content-type")?.split(";")[0] ?? null,
      location: redirect ? `${redirect.origin}${redirect.pathname}` : null,
    });
  }
  return results;
}
