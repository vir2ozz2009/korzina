import { expect, it } from "vitest";
import { BackupCoordinator } from "./coordinator";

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
