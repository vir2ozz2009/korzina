const account = "2dfac424ca4eaffa25ca82089bf82132";
const zone = "a323e0d92c93cbacba36cb63cab34f8f";

type Result = { success?: boolean; result?: unknown; result_info?: { total_pages?: number } };
async function read(path: string, token: string): Promise<unknown[]> {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Infrastructure lookup failed");
  const body = await response.json<Result>();
  if (body.success !== true || !Array.isArray(body.result) || (body.result_info?.total_pages ?? 1) > 1)
    throw new Error("Infrastructure lookup incomplete");
  return body.result;
}

function routeMatches(pattern: string, host: string) {
  const hostname = pattern
    .replace(/^https?:\/\//u, "")
    .split("/")[0]
    .toLowerCase();
  const expression = hostname
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"))
    .join(".*");
  return new RegExp(`^${expression}$`, "u").test(host);
}

export async function infrastructureAddressAvailable(slug: string, token: string): Promise<boolean> {
  if (!token || !/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/u.test(slug)) throw new Error("Infrastructure lookup unavailable");
  const host = `${slug}.korzina.app`;
  const [dns, domains, routes] = await Promise.all([
    read(`/zones/${zone}/dns_records?name=${encodeURIComponent(host)}&per_page=100`, token),
    read(`/accounts/${account}/workers/domains?hostname=${encodeURIComponent(host)}`, token),
    read(`/zones/${zone}/workers/routes`, token),
  ]);
  if (dns.length || domains.length) return false;
  return !routes.some((value) => {
    if (!value || typeof value !== "object" || !("pattern" in value) || typeof value.pattern !== "string")
      throw new Error("Infrastructure lookup incomplete");
    if (value.pattern === "*.korzina.app/*" && "script" in value && value.script === "korzina-stable") return false;
    return routeMatches(value.pattern, host);
  });
}
