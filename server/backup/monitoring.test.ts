import { env, exports } from "cloudflare:workers";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { setupPlatform } from "../testing/platform";
import { BackupAlerts } from "./alerts";
import { allObjects, backupRoot } from "./media";
import { checkBackupHealth, monitoredBackup } from "./service";

beforeAll(setupPlatform);
const time = Date.parse("2026-12-01T01:00:00Z");
const bindings = {
  ...env,
  APP_ENV: "production" as const,
  PLATFORM_BOT_TOKEN: "test-bot",
  PLATFORM_ADMIN_TELEGRAM_IDS: "123",
};
const state = new Map<string, string>();
const monitor = () =>
  new BackupAlerts(bindings, {
    async get(key) {
      return state.get(key);
    },
    async put(key, value) {
      state.set(key, value);
    },
  });
let texts: string[];
beforeEach(async () => {
  state.clear();
  texts = [];
  for (const object of await allObjects(env.BACKUPS)) await env.BACKUPS.delete(object.key);
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    texts.push(JSON.parse(String(init.body)).text);
    return Response.json({ ok: true });
  });
});
afterEach(() => vi.unstubAllGlobals());
it("checks missing copies independently and reports the explicit analytics configuration blocker", async () => {
  await checkBackupHealth(bindings, monitor(), time);
  expect(texts).toHaveLength(2);
  expect(texts.join()).toContain("26 часов");
  expect(texts.join()).toContain("CLOUDFLARE_ANALYTICS_TOKEN");
  await checkBackupHealth(bindings, monitor(), time);
  expect(texts).toHaveLength(2);
});
it("alerts backup failure without private error text and still checks account usage", async () => {
  const bad = {
    ...bindings,
    BACKUPS: {
      ...env.BACKUPS,
      head: async () => {
        throw new Error("private buyer secret");
      },
    } as R2Bucket,
  };
  await expect(monitoredBackup(bad, exports, monitor(), time)).rejects.toThrow("Production backup failed");
  expect(texts).toHaveLength(2);
  expect(texts.join()).toContain("ошибкой");
  expect(texts.join()).not.toContain("private buyer secret");
});
it("a healthy monitored backup creates the completion marker without a success alert", async () => {
  await monitoredBackup(bindings, exports, monitor(), time);
  expect(await env.BACKUPS.head(`${backupRoot}runs/${new Date(time).toISOString()}.json`)).not.toBeNull();
  expect(texts).toHaveLength(1);
  expect(texts[0]).toContain("расход");
});

it("stays silent after a successful backup with available analytics below every threshold", async () => {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.includes("api.cloudflare.com"))
      return Response.json({
        data: {
          viewer: {
            accounts: [
              {
                workersInvocationsAdaptive: [{ sum: { requests: 49999 } }],
                durableObjectsSqlStorageGroups: [],
                d1StorageAdaptiveGroups: [],
                r2StorageAdaptiveGroups: [],
              },
            ],
          },
        },
      });
    texts.push(JSON.parse(String(init.body)).text);
    return Response.json({ ok: true });
  });
  await monitoredBackup({ ...bindings, CLOUDFLARE_ANALYTICS_TOKEN: "test-analytics" }, exports, monitor(), time);
  expect(texts).toHaveLength(0);
});
