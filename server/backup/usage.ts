export type Usage = { day: string; workers: number; doSqlite: number; d1: number; r2: number };
type Group = { dimensions?: Record<string, string>; max?: Record<string, number>; sum?: { requests?: number } };
type Account = Record<string, Group[]>;
const accountId = "2dfac424ca4eaffa25ca82089bf82132";
const resourceLimit = 1000;
const metrics = [
  { dataset: "durableObjectsSqlStorageGroups", resource: "namespaceId", fields: "storedBytes", key: "doSqlite" },
  { dataset: "d1StorageAdaptiveGroups", resource: "databaseId", fields: "databaseSizeBytes", key: "d1" },
  { dataset: "r2StorageAdaptiveGroups", resource: "bucketName", fields: "payloadSize metadataSize", key: "r2" },
] as const;
export function previousUtcDay(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 86400000);
}
async function queryAccount(token: string, query: string): Promise<Account> {
  const response = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({ query: `{viewer{accounts(filter:{accountTag:"${accountId}"}){${query}}}}` }),
  });
  const body = (await response.json()) as { errors?: unknown[]; data?: { viewer?: { accounts?: Account[] } } };
  if (!response.ok || body.errors?.length || body.data?.viewer?.accounts?.length !== 1)
    throw new Error("Account analytics unavailable");
  return body.data.viewer.accounts[0];
}
function amount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw new Error("Invalid analytics");
  return value;
}
export async function accountUsage(token: string, now: Date): Promise<Usage> {
  try {
    if (!token) throw new Error("Missing analytics token");
    const start = previousUtcDay(now);
    const end = new Date(start.getTime() + 86400000);
    const range = `datetime_geq:"${start.toISOString()}",datetime_lt:"${end.toISOString()}"`;
    const discovery = await queryAccount(
      token,
      [
        `workersInvocationsAdaptive(limit:1,filter:{${range}}){sum{requests}}`,
        ...metrics.map(
          (metric) =>
            `${metric.dataset}(limit:${resourceLimit},filter:{${range}${metric.key === "r2" ? ',storageClass:"Standard"' : ""}}){dimensions{${metric.resource}}}`,
        ),
      ].join(" "),
    );
    const workers = discovery.workersInvocationsAdaptive;
    if (!Array.isArray(workers) || workers.length > 1) throw new Error("Invalid analytics");
    const usage: Usage = {
      day: start.toISOString().slice(0, 10),
      workers: workers.length ? amount(workers[0].sum?.requests) : 0,
      doSqlite: 0,
      d1: 0,
      r2: 0,
    };
    const samples: { alias: string; key: "doSqlite" | "d1" | "r2"; fields: string; query: string }[] = [];
    for (const metric of metrics) {
      const groups = discovery[metric.dataset];
      // A full page could omit resources. Fail visibly instead of undercounting storage.
      if (!Array.isArray(groups) || groups.length >= resourceLimit) throw new Error("Incomplete analytics");
      for (const group of groups) {
        const resource = group.dimensions?.[metric.resource];
        if (!resource) throw new Error("Invalid analytics resource");
        const alias = `s${samples.length}`;
        samples.push({
          alias,
          key: metric.key,
          fields: metric.fields,
          query: `${alias}:${metric.dataset}(limit:1,orderBy:[datetime_DESC],filter:{${range},${metric.resource}:${JSON.stringify(resource)}${metric.key === "r2" ? ',storageClass:"Standard"' : ""}}){dimensions{datetime} max{${metric.fields}}}`,
        });
      }
    }
    for (let offset = 0; offset < samples.length; offset += 8) {
      const batch = samples.slice(offset, offset + 8);
      // Select the latest sample separately for each resource. An account-wide max or
      // sum over time overcounts old samples and misses independent resource sizes.
      const latest = await queryAccount(token, batch.map((sample) => sample.query).join(" "));
      for (const sample of batch) {
        const groups = latest[sample.alias];
        if (!Array.isArray(groups) || groups.length !== 1) throw new Error("Missing analytics sample");
        const time = Date.parse(groups[0].dimensions?.datetime ?? "");
        if (!(time >= start.getTime() && time < end.getTime())) throw new Error("Invalid analytics sample");
        for (const field of sample.fields.split(" ")) usage[sample.key] += amount(groups[0].max?.[field]);
      }
    }
    return usage;
  } catch {
    // Cloudflare error bodies may echo credentials or private resource metadata.
    throw new Error("Account analytics unavailable");
  }
}
