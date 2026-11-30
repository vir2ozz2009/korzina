import { assertEmptyBootstrapResources, assertNoBootstrapData, BootstrapIntent } from "./release-bootstrap.ts";
import { CloudflareHttpError, type CloudflareReleaseClient } from "./release-client.ts";
import type { Release } from "./release-control.ts";
import { assertBootstrapResumeRouting, assertBootstrapRouting } from "./release-routing.ts";
import type { ReleaseState } from "./release-state.ts";
import { waitForReleaseCheck } from "./release-wait.ts";

type Deps = {
  client: CloudflareReleaseClient;
  ids: { platform: string; restore: string };
  state: ReleaseState;
  sha: string;
  demoRun: string;
  approved: boolean;
  dns: unknown;
  routes: unknown;
  domains: unknown;
  request(path: string): Promise<unknown>;
  current(): Promise<Release>;
  migrate(): Promise<void>;
  deploy(): Promise<void>;
  noAutomaticBuilds(): Promise<void>;
  smokeOnce(release: Release, includeShop: boolean): Promise<void>;
  verifyMediaDomain(): Promise<void>;
  routing(): Promise<[unknown, unknown, unknown]>;
  saveRoutingBaseline(dns: unknown, domains: unknown): Promise<void>;
};
export async function bootstrapStable(d: Deps): Promise<void> {
  if (!d.approved) throw new Error("Первое включение ресурсов отдельно не согласовано");
  let workerExists = true;
  try {
    await d.request("workers/workers/korzina-stable");
  } catch (error) {
    if (!(error instanceof CloudflareHttpError) || error.status !== 404) throw error;
    workerExists = false;
  }
  const names = [
    "korzina-stable-media",
    "korzina-stable-media-public",
    "korzina-stable-backups",
    "korzina-stable-restore-media",
  ];
  const objects = await Promise.all(names.map((name) => d.request(`r2/buckets/${name}/objects?per_page=1`)));
  const sql = "SELECT name FROM sqlite_master WHERE type='table'";
  const platformTables = (await d.client.query(d.ids.platform, sql)) as Array<{ name?: string }>;
  const restoreTables = await d.client.query(d.ids.restore, sql);
  const hasIntent = platformTables.some((table) => table.name === "release_bootstrap");
  if (!hasIntent) {
    if (workerExists) throw new Error("Стабильный Worker уже существует без записи первого включения");
    assertBootstrapRouting(d.dns, d.routes, d.domains);
    assertEmptyBootstrapResources(platformTables, restoreTables, objects);
  }
  const query = (sql: string, params?: string[]) => d.client.query(d.ids.platform, sql, params);
  await new BootstrapIntent(query).create(d.sha, d.demoRun);
  let deploy = !workerExists;
  if (workerExists) {
    assertBootstrapResumeRouting(d.dns, d.routes, d.domains);
    const consoleDomain = (d.domains as Array<{ hostname?: string }>).some(
      (domain) => domain.hostname === "console.korzina.app",
    );
    if (!consoleDomain) {
      await d.noAutomaticBuilds();
      const existing = await d.current();
      if (existing.sha !== d.sha) throw new Error("Созданный Worker принадлежит другой ревизии");
      deploy = true;
    }
  }
  if (deploy) {
    assertEmptyBootstrapResources([], restoreTables, objects);
    await assertNoBootstrapData(query);
    await d.migrate();
    await d.deploy();
  }
  await d.noAutomaticBuilds();
  let actual: Release | undefined;
  await waitForReleaseCheck(async () => {
    const published = await d.current();
    if (published.sha !== d.sha) throw new Error("Начальная версия не совпадает с одобренной");
    actual = published;
  }, 240_000);
  const initial = actual as Release | undefined;
  if (!initial) throw new Error("Начальная версия не подтверждена");
  await waitForReleaseCheck(() => d.smokeOnce(initial, false), 240_000);
  await d.verifyMediaDomain();
  const [initialDns, initialRoutes, initialDomains] = await d.routing();
  assertBootstrapResumeRouting(initialDns, initialRoutes, initialDomains);
  await d.saveRoutingBaseline(initialDns, initialDomains);
  if (platformTables.some((table) => table.name === "release_control")) {
    const saved = await d.state.read();
    if (saved.current.version !== initial.version || saved.current.sha !== initial.sha)
      throw new Error("Состояние выпуска не совпадает с начальной версией");
  } else await d.state.initialize(initial);
}
