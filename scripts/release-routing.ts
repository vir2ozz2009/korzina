type Dns = { name?: string; type?: string; content?: string; proxied?: boolean };
type Route = { pattern?: string; script?: string | null };
type Domain = { hostname?: string };
export function assertReleaseRouting(inputDns: unknown, inputRoutes: unknown, inputDomains: unknown): void {
  if (!Array.isArray(inputDns) || !Array.isArray(inputRoutes) || !Array.isArray(inputDomains))
    throw new Error("Неполная инвентаризация маршрутов");
  const dns = inputDns as Dns[];
  const routes = inputRoutes as Route[];
  const domains = inputDomains as Domain[];
  if (
    dns.some((d) => typeof d.name !== "string" || typeof d.type !== "string") ||
    routes.some((r) => typeof r.pattern !== "string") ||
    domains.some((d) => typeof d.hostname !== "string")
  )
    throw new Error("Неполная инвентаризация маршрутов");
  const oneRoute = (pattern: string, script: string | null) => {
    const matches = routes.filter((route) => route.pattern === pattern);
    return matches.length === 1 && (script === null ? matches[0].script == null : matches[0].script === script);
  };
  if (
    !dns.some((d) => d.name === "*.korzina.app" && d.type === "AAAA" && d.content === "100::" && d.proxied === true) ||
    !oneRoute("*.korzina.app/*", "korzina-stable") ||
    !oneRoute("console.korzina.app/*", "korzina-stable")
  )
    throw new Error("Нет согласованного wildcard или служебного маршрута");
  const required = new Set([
    "app.korzina.app",
    "admin.korzina.app",
    "lavka.korzina.app",
    "demo.korzina.app",
    "*.demo.korzina.app",
    "media.demo.korzina.app",
    "media-stable.korzina.app",
  ]);
  for (const d of dns) {
    if (
      ["A", "AAAA", "CNAME"].includes(d.type ?? "") &&
      d.name !== "*.korzina.app" &&
      d.name !== "console.korzina.app" &&
      /^(?:\*\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.korzina\.app$/i.test(d.name ?? "")
    )
      required.add(d.name as string);
  }
  for (const d of domains)
    if (d.hostname?.endsWith(".korzina.app") && d.hostname !== "console.korzina.app") required.add(d.hostname);
  for (const host of required) {
    const matches = routes.filter((route) => route.pattern === `${host}/*`);
    if (matches.length !== 1 || matches[0].script === "korzina-stable")
      throw new Error(`Не защищён занятый адрес: ${host}`);
  }
  for (const route of routes) {
    const pattern = route.pattern as string;
    if (
      pattern === "*.korzina.app/*" ||
      pattern === "console.korzina.app/*" ||
      [...required].some((host) => pattern === `${host}/*`)
    )
      continue;
    const hostPattern = pattern.replace(/^https?:\/\//i, "").split("/")[0];
    const expression = hostPattern
      .split("*")
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*");
    if (
      /\.korzina\.app(?:\/|$)/i.test(pattern) ||
      new RegExp(`^${expression}$`, "i").test("release-route-probe.korzina.app")
    )
      throw new Error("Обнаружен неучтённый маршрут поддомена");
  }
}
export function assertBootstrapRouting(inputDns: unknown, inputRoutes: unknown, inputDomains: unknown): void {
  if (!Array.isArray(inputDns) || !Array.isArray(inputRoutes) || !Array.isArray(inputDomains))
    throw new Error("Неполная инвентаризация маршрутов");
  const dns = inputDns as Dns[];
  const routes = inputRoutes as Route[];
  const domains = inputDomains as Domain[];
  if (
    dns.some((d) => typeof d.name !== "string") ||
    routes.some((r) => typeof r.pattern !== "string") ||
    domains.some((d) => typeof d.hostname !== "string")
  )
    throw new Error("Неполная инвентаризация маршрутов");
  if (
    dns.some((d) => ["console.korzina.app", "*.korzina.app"].includes(d.name?.toLowerCase() ?? "")) ||
    domains.some((d) => d.hostname?.toLowerCase() === "console.korzina.app")
  )
    throw new Error("Служебный адрес или wildcard уже заняты");
  for (const route of routes) {
    const host = (route.pattern as string)
      .replace(/^https?:\/\//i, "")
      .split("/")[0]
      .toLowerCase();
    const pattern = host
      .split("*")
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*");
    if (new RegExp(`^${pattern}$`).test("console.korzina.app"))
      throw new Error("Существующий маршрут пересекает console");
  }
}
export function assertMediaDomain(input: unknown): void {
  const domain = input as { domain?: string; enabled?: boolean; status?: { ownership?: string; ssl?: string } } | null;
  if (
    domain?.domain !== "media-stable.korzina.app" ||
    domain.enabled !== true ||
    domain.status?.ownership !== "active" ||
    domain.status.ssl !== "active"
  )
    throw new Error("Служебный media домен ещё не готов");
}
export function assertNoAutomaticBuilds(input: unknown): void {
  if (!Array.isArray(input) || input.length !== 0)
    throw new Error("У стабильного Worker обнаружена автоматическая сборка");
}
export function assertBootstrapResumeRouting(inputDns: unknown, inputRoutes: unknown, inputDomains: unknown): void {
  if (!Array.isArray(inputDns) || !Array.isArray(inputRoutes) || !Array.isArray(inputDomains))
    throw new Error("Неполная инвентаризация маршрутов");
  const domains = inputDomains as Array<Domain & { service?: string }>;
  const consoleDomains = domains.filter((d) => d.hostname?.toLowerCase() === "console.korzina.app");
  if (consoleDomains.length === 0) {
    assertBootstrapRouting(inputDns, inputRoutes, inputDomains);
    return;
  }
  if (consoleDomains.length !== 1 || consoleDomains[0].service !== "korzina-stable")
    throw new Error("Console назначен другому сервису");
  assertBootstrapRouting(
    (inputDns as Dns[]).filter((d) => d.name?.toLowerCase() !== "console.korzina.app"),
    (inputRoutes as Route[]).filter((r) => !(r.pattern === "console.korzina.app/*" && r.script === "korzina-stable")),
    domains.filter((d) => d.hostname?.toLowerCase() !== "console.korzina.app"),
  );
}
export function assertWildcardTls(input: unknown): void {
  if (
    !Array.isArray(input) ||
    !input.some(
      (pack) => pack?.status === "active" && Array.isArray(pack.hosts) && pack.hosts.includes("*.korzina.app"),
    )
  )
    throw new Error("Нет активного TLS для *.korzina.app");
}
