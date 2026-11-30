type Dns = { id?: string; name?: string; type?: string; content?: string; proxied?: boolean };
type Domain = { id?: string; hostname?: string; service?: string };
type Trace = { trace?: Trace[]; type?: string; matched?: boolean; step_name?: string };
export function traceWorkers(input: unknown): string[] {
  const root = input as Trace | null;
  if (!Array.isArray(root?.trace)) throw new Error("Нет результата симуляции маршрута");
  const workers: string[] = [];
  const visit = (items: Trace[]) => {
    for (const item of items) {
      if (item.type === "user_worker" && item.matched) {
        if (!item.step_name) throw new Error("Симуляция не указала Worker");
        workers.push(item.step_name);
      }
      if (item.trace) visit(item.trace);
    }
  };
  visit(root.trace);
  return workers.sort();
}
export async function routeSnapshot(
  inputDns: unknown,
  inputDomains: unknown,
  trace: (host: string) => Promise<string[]>,
): Promise<string> {
  if (!Array.isArray(inputDns) || !Array.isArray(inputDomains)) throw new Error("Неполная инвентаризация маршрутов");
  const dns = (inputDns as Dns[])
    .filter(
      (d) =>
        d.name !== "console.korzina.app" &&
        d.name !== "*.korzina.app" &&
        ["A", "AAAA", "CNAME"].includes(d.type ?? "") &&
        /^(?:\*\.)?(?:[a-z0-9-]+\.)+korzina\.app$/i.test(d.name ?? ""),
    )
    .map((d) => ({
      id: d.id ?? null,
      name: d.name,
      type: d.type,
      content: d.content ?? null,
      proxied: d.proxied ?? null,
    }))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const domains = (inputDomains as Domain[])
    .filter((d) => d.hostname?.endsWith(".korzina.app") && d.hostname !== "console.korzina.app")
    .map((d) => ({ id: d.id ?? null, hostname: d.hostname, service: d.service ?? null }))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const mustHaveWorker = ["app.korzina.app", "admin.korzina.app", "lavka.korzina.app", "demo.korzina.app"];
  const hosts = [
    ...new Set([
      ...mustHaveWorker,
      "media.demo.korzina.app",
      "media-stable.korzina.app",
      ...dns.map((d) => d.name as string),
      ...domains.map((d) => d.hostname as string),
    ]),
  ].sort();
  const traces = await Promise.all(
    hosts.map(async (host) => {
      const workers = await trace(host.replace(/^\*\./, "release-route-probe."));
      if (!Array.isArray(workers) || (mustHaveWorker.includes(host) && workers.length === 0))
        throw new Error(`Нет подтверждения маршрута ${host}`);
      return { host, workers };
    }),
  );
  return JSON.stringify({ dns, domains, traces });
}
export async function verifyRouteSnapshot(
  baseline: string,
  dns: unknown,
  domains: unknown,
  trace: (host: string) => Promise<string[]>,
): Promise<void> {
  if (!baseline || (await routeSnapshot(dns, domains, trace)) !== baseline)
    throw new Error("Защищённые адреса или их назначение изменились");
}
