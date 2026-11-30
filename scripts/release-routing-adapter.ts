import type { CloudflareReleaseClient } from "./release-client.ts";
import { assertReleaseRouting } from "./release-routing.ts";
import type { RoutingRollout } from "./release-routing-rollout.ts";

type Route = { id: string; pattern: string; script?: string | null };
type Dns = { id: string; name: string; type: string; content?: string; proxied?: boolean };
type Domain = { hostname: string; service?: string };
type Deps = {
  client: CloudflareReleaseClient;
  zone: string;
  inventory(): Promise<[unknown, unknown, unknown]>;
  verifyProtected(): Promise<void>;
};
const wildcard = "*.korzina.app/*";
const consoleRoute = "console.korzina.app/*";
const dnsRecord = { name: "*.korzina.app", type: "AAAA", content: "100::", proxied: true, ttl: 1 };

export function cloudflareRouting(d: Deps): RoutingRollout {
  const created = new Map<string, { path: string; record: Route | Dns }>();
  async function plan() {
    const [inputDns, inputRoutes, inputDomains] = await d.inventory();
    if (!Array.isArray(inputDns) || !Array.isArray(inputRoutes) || !Array.isArray(inputDomains))
      throw new Error("Неполная инвентаризация маршрутов");
    const dns = inputDns as Dns[];
    const routes = inputRoutes as Route[];
    const domains = inputDomains as Domain[];
    if (dns.some((r) => !r.id || !r.name || !r.type) || routes.some((r) => !r.id || !r.pattern))
      throw new Error("Неполная инвентаризация маршрутов");
    const consoles = domains.filter((r) => r.hostname === "console.korzina.app");
    if (consoles.length !== 1 || consoles[0].service !== "korzina-stable")
      throw new Error("Сначала требуется готовый console стабильного Worker");
    const occupied = dns.filter((r) => r.name === dnsRecord.name);
    if (occupied.length > 1 || occupied.some((r) => r.type !== "AAAA" || r.content !== "100::" || r.proxied !== true))
      throw new Error("Wildcard DNS уже занят");
    const hosts = new Set([
      "app.korzina.app",
      "admin.korzina.app",
      "lavka.korzina.app",
      "demo.korzina.app",
      "*.demo.korzina.app",
      "media.demo.korzina.app",
      "media-stable.korzina.app",
    ]);
    for (const r of dns)
      if (
        ["A", "AAAA", "CNAME"].includes(r.type) &&
        r.name.endsWith(".korzina.app") &&
        ![dnsRecord.name, "console.korzina.app"].includes(r.name)
      )
        hosts.add(r.name);
    for (const r of domains)
      if (r.hostname?.endsWith(".korzina.app") && r.hostname !== "console.korzina.app") hosts.add(r.hostname);
    const missing = [...hosts]
      .sort()
      .map((host) => `${host}/*`)
      .filter((pattern) => !routes.some((r) => r.pattern === pattern));
    if (!routes.some((r) => r.pattern === consoleRoute)) missing.push(consoleRoute);
    const hasWildcard = routes.some((r) => r.pattern === wildcard);
    assertReleaseRouting(
      occupied.length ? dns : [...dns, dnsRecord],
      [
        ...routes,
        ...missing.map((pattern) => ({ pattern, script: pattern === consoleRoute ? "korzina-stable" : null })),
        ...(hasWildcard ? [] : [{ pattern: wildcard, script: "korzina-stable" }]),
      ],
      domains,
    );
    return { dns, routes, complete: !!occupied.length && hasWildcard && missing.length === 0, exclusions: missing };
  }
  async function add(path: string, record: object): Promise<string> {
    const result = (await d.client.zoneWrite(d.zone, path, "POST", record)) as { id?: string };
    if (!result?.id || !/^[a-zA-Z0-9-]+$/.test(result.id))
      throw new Error("Создание записи не подтверждено; нужна сверка");
    created.set(result.id, { path, record: { ...record, id: result.id } as Route | Dns });
    return result.id;
  }
  async function remove(id: string) {
    const owned = created.get(id);
    if (!owned) throw new Error("Нельзя удалить запись другой операции");
    const inventory = await d.inventory();
    const records = (owned.path === "dns_records" ? inventory[0] : inventory[1]) as Array<Route | Dns>;
    const actual = records.find((r) => r.id === id);
    if (
      !actual ||
      Object.entries(owned.record).some(([key, value]) => key !== "ttl" && actual[key as keyof typeof actual] !== value)
    )
      throw new Error("Созданная запись изменилась; автоматический возврат остановлен");
    await d.client.zoneWrite(d.zone, `${owned.path}/${id}`, "DELETE");
    const after = await d.inventory();
    if ((after[owned.path === "dns_records" ? 0 : 1] as Array<{ id: string }>).some((r) => r.id === id))
      throw new Error("Удаление записи не подтверждено");
    created.delete(id);
  }
  return {
    preflight: plan,
    verifyProtected: d.verifyProtected,
    async addException(pattern) {
      const p = await plan();
      if (p.routes.some((r) => r.pattern === pattern)) return null;
      if (!p.exclusions.includes(pattern)) throw new Error("Исключение не входит в план");
      return add("workers/routes", { pattern, ...(pattern === consoleRoute ? { script: "korzina-stable" } : {}) });
    },
    removeException: remove,
    async addDns() {
      if ((await plan()).dns.some((r) => r.name === dnsRecord.name)) return null;
      return add("dns_records", dnsRecord);
    },
    removeDns: remove,
    async addWildcard() {
      const p = await plan();
      if (p.exclusions.length || !p.dns.some((r) => r.name === dnsRecord.name))
        throw new Error("Исключения и DNS ещё не готовы");
      if (p.routes.some((r) => r.pattern === wildcard)) return null;
      return add("workers/routes", { pattern: wildcard, script: "korzina-stable" });
    },
    removeWildcard: remove,
  };
}
