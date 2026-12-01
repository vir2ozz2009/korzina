import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BackupAlerts } from "./alerts";
import { allObjects, backupRoot } from "./media";

const now = Date.parse("2026-12-01T03:15:00Z");
const secrets = { PLATFORM_BOT_TOKEN: "platform-test-token", PLATFORM_ADMIN_TELEGRAM_IDS: "123, 456 123" };
let messages: { chat_id: string; text: string }[];
let state: Map<string, string>;
const storage = {
  async get(key: string) {
    return state.get(key);
  },
  async put(key: string, value: string) {
    state.set(key, value);
  },
};
const monitor = () => new BackupAlerts({ ...env, ...secrets }, storage);
async function completed(time: number) {
  await env.BACKUPS.put(`${backupRoot}runs/${new Date(time).toISOString()}.json`, "{}");
}
beforeEach(async () => {
  state = new Map();
  messages = [];
  for (const object of await allObjects(env.BACKUPS)) await env.BACKUPS.delete(object.key);
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    messages.push(JSON.parse(String(init.body)));
    return Response.json({ ok: true });
  });
});
afterEach(() => vi.unstubAllGlobals());
it("deduplicates backup failure and missing-fresh-backup alerts across monitor restarts", async () => {
  await completed(now - 27 * 3600000);
  await monitor().backup(now, true);
  await monitor().backup(now);
  expect(messages).toHaveLength(2);
  expect(messages.map((m) => m.chat_id)).toEqual(["123", "456"]);
  expect(messages[0].text).toContain("Копия");
  expect(messages[0].text).not.toContain("platform-test-token");
  await completed(now);
  await monitor().backup(now);
  expect(messages).toHaveLength(2);
  await monitor().backup(now + 27 * 3600000);
  expect(messages).toHaveLength(4);
});
it("stays silent for fresh backups and alerts when no backup exists", async () => {
  await monitor().backup(now);
  await monitor().backup(now + 3600000);
  expect(messages).toHaveLength(2);
  messages = [];
  await completed(now - 26 * 3600000);
  await monitor().backup(now);
  expect(messages).toHaveLength(0);
});
it("warns once per day at exactly 50% with the limit name and amount, and stays silent below it", async () => {
  const usage = { day: "2026-11-30", workers: 49999, doSqlite: 2.5e9 - 1, d1: 2.5e9 - 1, r2: 5e9 - 1 };
  await monitor().usage(usage);
  expect(messages).toHaveLength(0);
  await monitor().usage({ ...usage, workers: 50000, doSqlite: 2.5e9, d1: 2.5e9, r2: 5e9 });
  await monitor().usage({ ...usage, workers: 90000 });
  expect(messages).toHaveLength(2);
  for (const text of ["Workers", "50000 / 100000", "DO SQLite", "D1", "R2 Standard", "50%"])
    expect(messages[0].text).toContain(text);
});
it("retries only undelivered recipients and does not leak Telegram errors", async () => {
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const message = JSON.parse(String(init.body));
    messages.push(message);
    return Response.json({ ok: message.chat_id !== "456", description: "secret test" });
  });
  await expect(monitor().backup(now, true)).rejects.toThrow("Platform alert delivery failed");
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    messages.push(JSON.parse(String(init.body)));
    return Response.json({ ok: true });
  });
  await monitor().backup(now, true);
  expect(messages.map((m) => m.chat_id)).toEqual(["123", "456", "456"]);
});
it("reports unavailable analytics without pretending that usage is below the limit", async () => {
  await monitor().usageUnavailable(new Date(now));
  await monitor().usageUnavailable(new Date(now));
  expect(messages).toHaveLength(2);
  expect(messages[0].text).toContain("расход");
});

it("delivers a backup incident even if the backup bucket cannot be listed", async () => {
  const unavailable = {
    ...env,
    ...secrets,
    BACKUPS: {
      list: async () => {
        throw new Error("private bucket error");
      },
    } as unknown as R2Bucket,
  };
  const alerts = new BackupAlerts(unavailable, storage);
  await alerts.backup(now, true);
  await alerts.backup(now);
  expect(messages).toHaveLength(2);
  expect(messages[0].text).toContain("ошибкой");
  expect(messages[0].text).not.toContain("private bucket error");
});

it("retries a pending failed-backup alert after a fresh manifest exists, only for undelivered admins", async () => {
  await completed(now);
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const message = JSON.parse(String(init.body));
    messages.push(message);
    return Response.json({ ok: message.chat_id !== "456" });
  });
  await expect(monitor().backup(now, true)).rejects.toThrow("Platform alert delivery failed");
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    messages.push(JSON.parse(String(init.body)));
    return Response.json({ ok: true });
  });
  await monitor().backup(now + 3600000);
  await monitor().backup(now + 2 * 3600000);
  expect(messages.map((message) => message.chat_id)).toEqual(["123", "456", "456"]);
  expect(messages[2].text).toContain("ошибкой");
});
