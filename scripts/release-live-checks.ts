import type { CloudflareReleaseClient } from "./release-client.ts";
import { CloudflareHttpError } from "./release-client.ts";
import { activeVersion, assertUploadedBindings, releaseForVersion } from "./release-cloudflare.ts";
import type { Release } from "./release-control.ts";
import { protectedHttpSnapshot } from "./release-route-http.ts";
import { routeSnapshot, traceWorkers, verifyRouteSnapshot } from "./release-route-proof.ts";
import { assertMediaDomain, assertNoAutomaticBuilds, assertWildcardTls } from "./release-routing.ts";
import { waitForReleaseCheck } from "./release-wait.ts";

export function releaseChecks(client: CloudflareReleaseClient, ids: { platform: string; restore: string }) {
  const worker = "korzina-stable";
  const request = (path: string, body?: unknown) => client.request(path, body);
  async function verifyResources() {
    for (const [id, name] of [
      [ids.platform, "korzina-stable-platform"],
      [ids.restore, "korzina-stable-restore-platform"],
    ]) {
      const database = (await request(`d1/database/${id}`)) as { uuid?: string; name?: string };
      if (database.uuid !== id || database.name !== name) throw new Error("D1 не соответствует согласованным ресурсам");
    }
    for (const name of [
      "korzina-stable-media",
      "korzina-stable-media-public",
      "korzina-stable-backups",
      "korzina-stable-restore-media",
    ]) {
      const bucket = (await request(`r2/buckets/${name}`)) as { name?: string };
      if (bucket.name !== name) throw new Error("R2 не соответствует согласованным ресурсам");
    }
  }
  async function verifyMediaDomain() {
    assertMediaDomain(await request("r2/buckets/korzina-stable-media-public/domains/custom/media-stable.korzina.app"));
  }
  async function noAutomaticBuilds() {
    const workerInfo = (await request(`workers/workers/${worker}`)) as { id?: string; name?: string };
    if (!/^[a-f0-9]{32}$/.test(workerInfo.id ?? "") || workerInfo.name !== worker) throw new Error("Неверный Worker");
    try {
      assertNoAutomaticBuilds(await request(`builds/workers/${workerInfo.id}/triggers`));
    } catch (error) {
      if (!(error instanceof CloudflareHttpError) || error.status !== 404) throw error;
    }
  }
  async function routing() {
    const zone = "a323e0d92c93cbacba36cb63cab34f8f";
    return Promise.all([
      client.zoneList(zone, "dns_records?per_page=100"),
      client.zoneList(zone, "workers/routes?per_page=100"),
      client.accountList("workers/domains?per_page=100"),
    ]);
  }
  async function verifyWildcardTls() {
    assertWildcardTls(await client.zoneList("a323e0d92c93cbacba36cb63cab34f8f", "ssl/certificate_packs?per_page=50"));
  }
  async function traceHost(host: string): Promise<string[]> {
    const result = await request("request-tracer/trace", {
      url: `https://${host}/`,
      method: "GET",
      skip_response: true,
    });
    return traceWorkers(result);
  }
  async function saveRoutingBaseline(dns: unknown, domains: unknown) {
    const snapshot = await routeSnapshot(dns, domains, traceHost);
    const baseline = JSON.stringify({ snapshot, http: await protectedHttpSnapshot(snapshot) });
    await client.query(
      ids.platform,
      "CREATE TABLE IF NOT EXISTS release_route_baseline (id INTEGER PRIMARY KEY CHECK(id=1), snapshot TEXT NOT NULL)",
    );
    await client.query(
      ids.platform,
      "INSERT INTO release_route_baseline(id,snapshot) VALUES(1,?) ON CONFLICT(id) DO NOTHING",
      [baseline],
    );
    const rows = (await client.query(ids.platform, "SELECT snapshot FROM release_route_baseline WHERE id=1")) as Array<{
      snapshot?: string;
    }>;
    if (rows.length !== 1 || rows[0].snapshot !== baseline)
      throw new Error("Исходные маршруты изменились до первого включения");
  }
  async function verifyRoutingBaseline(dns: unknown, domains: unknown) {
    const rows = (await client.query(ids.platform, "SELECT snapshot FROM release_route_baseline WHERE id=1")) as Array<{
      snapshot?: string;
    }>;
    if (rows.length !== 1 || !rows[0].snapshot) throw new Error("Нет исходной проверки защищённых маршрутов");
    const baseline = JSON.parse(rows[0].snapshot) as { snapshot: string; http: unknown };
    await verifyRouteSnapshot(baseline.snapshot, dns, domains, traceHost);
    if (JSON.stringify(await protectedHttpSnapshot(baseline.snapshot)) !== JSON.stringify(baseline.http))
      throw new Error("Фактическое HTTPS-поведение защищённых адресов изменилось");
  }
  async function current(): Promise<Release> {
    const deployment = await request(`workers/scripts/${worker}/deployments?per_page=1`);
    const version = activeVersion(deployment);
    const detail = await request(`workers/workers/${worker}/versions/${version}`);
    assertUploadedBindings(detail, ids.platform, ids.restore, true);
    return releaseForVersion(detail, version);
  }
  async function versionList(): Promise<Array<{ id: string }>> {
    const result = await request(`workers/workers/${worker}/versions?per_page=100`);
    if (!Array.isArray(result) || result.some((item) => typeof item.id !== "string"))
      throw new Error("Неверный список версий");
    return result;
  }
  async function smokeOnce(release: Release, includeShop = true): Promise<void> {
    const slug = process.env.RELEASE_SMOKE_SHOP ?? "";
    if (includeShop && (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 40))
      throw new Error("Нужен учебный стабильный магазин для smoke");
    for (const host of includeShop ? ["console.korzina.app", `${slug}.korzina.app`] : ["console.korzina.app"]) {
      const path = host.startsWith("console.") ? "/admin" : "/";
      const page = await fetch(`https://${host}${path}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
        redirect: "error",
      });
      const html = await page.text();
      if (!page.ok || !html.includes(`name="build-revision" content="${release.sha}"`))
        throw new Error(`SHA не подтверждён: ${host}`);
      const asset = /<script[^>]+type="module"[^>]+src="([^"]+)"/.exec(html)?.[1];
      if (!asset?.startsWith("/assets/")) throw new Error(`Нет клиентского скрипта: ${host}`);
      const js = await fetch(`https://${host}${asset}`, { signal: AbortSignal.timeout(10_000), redirect: "error" });
      if (!js.ok || !/javascript/.test(js.headers.get("content-type") ?? ""))
        throw new Error(`Недоступен клиентский скрипт: ${host}`);
      await js.body?.cancel();
    }
    if (!includeShop) return;
    const registered = (await client.query(
      ids.platform,
      "SELECT id,status FROM shops WHERE slug=? AND status IN ('draft','active','paused') AND NOT EXISTS (SELECT 1 FROM platform_settings WHERE key='address-pending:' || shops.id)",
      [slug],
    )) as Array<{ id: string; status: string }>;
    if (registered.length !== 1) throw new Error("Учебный магазин не готов в стабильном реестре");
    const health = await fetch(`https://${slug}.korzina.app/api/platform/address-health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    });
    const identity = health.ok ? ((await health.json()) as { id?: string; environment?: string }) : null;
    if (identity?.id !== registered[0].id || identity.environment !== "production")
      throw new Error("Адрес учебного магазина разрешается неверно");
    if (registered[0].status === "draft") return;
    const shop = await fetch(`https://${slug}.korzina.app/api/shop`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    });
    const actual = shop.ok ? ((await shop.json()) as { slug?: string; id?: string }) : null;
    if (actual?.slug !== slug || actual.id !== registered[0].id)
      throw new Error("API учебного магазина не подтверждён");
  }
  const smoke = (release: Release) => waitForReleaseCheck(() => smokeOnce(release), 240_000);

  return {
    verifyResources,
    verifyMediaDomain,
    verifyWildcardTls,
    noAutomaticBuilds,
    routing,
    saveRoutingBaseline,
    verifyRoutingBaseline,
    current,
    versionList,
    smokeOnce,
    smoke,
  };
}
