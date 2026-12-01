import { afterEach, expect, it, vi } from "vitest";
import { accountUsage } from "./usage";

afterEach(() => vi.unstubAllGlobals());
const day = new Date("2026-12-01T01:00:00Z");
function analytics(requests = 50000) {
  const bodies: { query: string }[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    bodies.push(body);
    return Response.json({
      data: {
        viewer: {
          accounts: [
            bodies.length === 1
              ? {
                  workersInvocationsAdaptive: [{ sum: { requests } }],
                  durableObjectsSqlStorageGroups: [
                    { dimensions: { namespaceId: "do-a" } },
                    { dimensions: { namespaceId: "do-b" } },
                  ],
                  d1StorageAdaptiveGroups: [{ dimensions: { databaseId: "d1-a" } }],
                  r2StorageAdaptiveGroups: [{ dimensions: { bucketName: "r2-a", storageClass: "Standard" } }],
                }
              : {
                  s0: [{ dimensions: { datetime: "2026-11-30T23:00:00Z" }, max: { storedBytes: 1e9 } }],
                  s1: [{ dimensions: { datetime: "2026-11-30T23:30:00Z" }, max: { storedBytes: 1.5e9 } }],
                  s2: [{ dimensions: { datetime: "2026-11-30T23:00:00Z" }, max: { databaseSizeBytes: 2.5e9 } }],
                  s3: [
                    { dimensions: { datetime: "2026-11-30T23:50:00Z" }, max: { payloadSize: 4e9, metadataSize: 1e9 } },
                  ],
                },
          ],
        },
      },
    });
  });
  return bodies;
}
it("counts the previous UTC day's entire account and sums latest samples per resource at the 50% boundary", async () => {
  const bodies = analytics();
  expect(await accountUsage("test-token", day)).toEqual({
    day: "2026-11-30",
    workers: 50000,
    doSqlite: 2.5e9,
    d1: 2.5e9,
    r2: 5e9,
  });
  expect(bodies[0].query).toContain('accountTag:"2dfac424ca4eaffa25ca82089bf82132"');
  expect(bodies[0].query).toContain('datetime_geq:"2026-11-30T00:00:00.000Z"');
  expect(bodies[0].query).toContain('datetime_lt:"2026-12-01T00:00:00.000Z"');
  expect(bodies[0].query).not.toContain("scriptName");
  expect(bodies[1].query).toContain('namespaceId:"do-b"');
  expect(bodies[1].query).toContain("limit:1,orderBy:[datetime_DESC]");
  expect(bodies[1].query).toContain('storageClass:"Standard"');
});
it("rejects unreadable or incomplete analytics instead of reporting zero", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ errors: [{ message: "private token echoed" }] }));
  await expect(accountUsage("test-token", day)).rejects.toThrow("Account analytics unavailable");
  vi.stubGlobal("fetch", async () => Response.json({ data: { viewer: { accounts: [] } } }));
  await expect(accountUsage("test-token", day)).rejects.toThrow("Account analytics unavailable");
});
it("refuses a truncated resource list", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({
      data: {
        viewer: {
          accounts: [
            {
              workersInvocationsAdaptive: [],
              durableObjectsSqlStorageGroups: Array.from({ length: 1000 }, (_, i) => ({
                dimensions: { namespaceId: String(i) },
              })),
              d1StorageAdaptiveGroups: [],
              r2StorageAdaptiveGroups: [],
            },
          ],
        },
      },
    }),
  );
  await expect(accountUsage("test-token", day)).rejects.toThrow("Account analytics unavailable");
});

it("loads all resources within Cloudflare's per-query node limit", async () => {
  let calls = 0;
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    calls++;
    const { query } = JSON.parse(String(init.body));
    let data: Record<string, unknown>;
    if (calls === 1) {
      data = {
        workersInvocationsAdaptive: [],
        durableObjectsSqlStorageGroups: Array.from({ length: 17 }, (_, i) => ({
          dimensions: { namespaceId: `do-${i}` },
        })),
        d1StorageAdaptiveGroups: [],
        r2StorageAdaptiveGroups: [],
      };
    } else {
      const aliases = [...query.matchAll(/(s\d+):durableObjectsSqlStorageGroups/g)].map((m: RegExpMatchArray) => m[1]);
      if (aliases.length > 8) return Response.json({ errors: [{ message: "Too many nodes" }] });
      data = Object.fromEntries(
        aliases.map((alias: string) => [
          alias,
          [{ dimensions: { datetime: "2026-11-30T23:00:00Z" }, max: { storedBytes: 100 } }],
        ]),
      );
    }
    return Response.json({ data: { viewer: { accounts: [data] } } });
  });
  expect((await accountUsage("test-token", day)).doSqlite).toBe(1700);
  expect(calls).toBe(4);
});
