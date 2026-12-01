import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { BackupCoordinator, BackupWatchdog, backupCoordinatorId } from "./coordinator";

it("serializes duplicate and overlapping schedules, remembers success, and permits retry after failure", async () => {
  let saved: number | undefined;
  const storage = {
    async get() {
      return saved;
    },
    async put(_key: string, value: number) {
      saved = value;
    },
  };
  let calls = 0;
  let unblock: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    unblock = resolve;
  });
  const coordinator = new BackupCoordinator(storage, async () => {
    calls++;
    if (calls === 1) await gate;
    if (calls === 2) throw new Error("failed");
  });
  const first = coordinator.run(100);
  const duplicate = coordinator.run(100);
  const next = coordinator.run(200);
  await Promise.resolve();
  unblock?.();
  await first;
  await duplicate;
  await expect(next).rejects.toThrow("failed");
  expect(calls).toBe(2);
  expect(saved).toBe(100);
  await coordinator.run(200);
  expect(calls).toBe(3);
  expect(saved).toBe(200);
  const restarted = new BackupCoordinator(storage, async () => {
    throw new Error("duplicate");
  });
  await restarted.run(200);
});

it("runs and deduplicates the independent watchdog even when the night backup failed", async () => {
  const saved = new Map<string, number>();
  const storage = {
    async get(key: string) {
      return saved.get(key);
    },
    async put(key: string, time: number) {
      saved.set(key, time);
    },
  };
  let checks = 0;
  const coordinator = new BackupCoordinator(
    storage,
    async () => {
      throw new Error("backup failed");
    },
    async () => {
      checks++;
    },
  );
  await expect(coordinator.run(100)).rejects.toThrow("backup failed");
  await coordinator.check(200);
  await coordinator.check(200);
  expect(checks).toBe(1);
  await coordinator.check(300);
  expect(checks).toBe(2);
});

it("persists the watchdog deadline through restarts and does not postpone it on backup failure", async () => {
  const now = Date.parse("2026-12-01T01:00:00Z");
  let alarm: number | null = null;
  const storage = {
    async getAlarm() {
      return alarm;
    },
    async setAlarm(time: number | Date) {
      alarm = Number(time);
    },
  };
  const watchdog = new BackupWatchdog(storage);
  await expect(
    watchdog.backup(now, now, async () => {
      throw new Error("backup failed");
    }),
  ).rejects.toThrow("backup failed");
  expect(alarm).toBe(now + 3600000);
  await new BackupWatchdog(storage).ensure(now + 1800000);
  expect(alarm).toBe(now + 3600000);
  await watchdog.backup(now + 1800000, now, async () => {});
  expect(alarm).toBe(now + 26 * 3600000 + 1000);
  await expect(
    watchdog.backup(now + 24 * 3600000, now, async () => {
      throw new Error("backup failed");
    }),
  ).rejects.toThrow("backup failed");
  expect(alarm).toBe(now + 26 * 3600000 + 1000);
});
it("rearms stale and failed watchdog checks hourly and fresh ones at their 26-hour deadline", async () => {
  const now = Date.parse("2026-12-01T03:00:00Z");
  let alarm: number | null = null;
  const storage = {
    async getAlarm() {
      return alarm;
    },
    async setAlarm(time: number | Date) {
      alarm = Number(time);
    },
  };
  const watchdog = new BackupWatchdog(storage);
  await watchdog.check(now, async () => now - 27 * 3600000);
  expect(alarm).toBe(now + 3600000);
  await expect(
    new BackupWatchdog(storage).check(now + 3600000, async () => {
      throw new Error("delivery failed");
    }),
  ).rejects.toThrow("delivery failed");
  expect(alarm).toBe(now + 2 * 3600000);
  await watchdog.check(now + 2 * 3600000, async () => now + 3600000);
  expect(alarm).toBe(now + 27 * 3600000 + 1000);
});

it("keeps the watchdog alarm when the real coordinator Durable Object is evicted", async () => {
  const stub = exports.Shop.get(exports.Shop.idFromName(backupCoordinatorId));
  const now = Date.now();
  try {
    await runInDurableObject(stub, async (_instance, ctx) => {
      await ctx.storage.deleteAlarm();
      await new BackupWatchdog(ctx.storage).backup(now, now, async () => {});
      expect(await ctx.storage.getAlarm()).toBe(now + 26 * 3600000 + 1000);
    });
    await evictDurableObject(stub);
    await runInDurableObject(stub, async (_instance, ctx) => {
      await new BackupWatchdog(ctx.storage).ensure(now + 3600000);
      expect(await ctx.storage.getAlarm()).toBe(now + 26 * 3600000 + 1000);
    });
  } finally {
    await runInDurableObject(stub, async (_instance, ctx) => {
      await ctx.storage.deleteAlarm();
    });
  }
});
