type Storage = { get(key: string): Promise<number | undefined>; put(key: string, value: number): Promise<void> };
export const backupCoordinatorId = "korzina-stable-backup-coordinator";
export class BackupCoordinator {
  private tail: Promise<void> = Promise.resolve();
  constructor(
    private readonly storage: Storage,
    private readonly task: (time: number) => Promise<void>,
    private readonly watchdog?: (time: number) => Promise<void>,
  ) {}
  run(time: number): Promise<void> {
    return this.enqueue("last-scheduled-backup", time, this.task);
  }
  check(time: number): Promise<void> {
    if (!this.watchdog) throw new Error("Backup watchdog not configured");
    return this.enqueue("last-backup-watchdog", time, this.watchdog);
  }
  private async enqueue(key: string, time: number, task: (time: number) => Promise<void>): Promise<void> {
    if (!Number.isSafeInteger(time) || time < 0) throw new Error("Invalid scheduled backup time");
    const run = this.tail
      .catch(() => {})
      .then(async () => {
        const completed = await this.storage.get(key);
        if (completed !== undefined && completed >= time) return;
        await task(time);
        await this.storage.put(key, time);
      });
    this.tail = run;
    await run;
  }
}

type AlarmStorage = {
  getAlarm(): Promise<number | null>;
  setAlarm(time: number | Date): Promise<void>;
};
export class BackupWatchdog {
  constructor(private readonly storage: AlarmStorage) {}
  async ensure(time: number) {
    if ((await this.storage.getAlarm()) === null) await this.storage.setAlarm(time + 3600000);
  }
  async backup(time: number, completed: number, task: () => Promise<void>) {
    // Arm before backup: a rejected task must leave an independent persisted alarm.
    await this.ensure(time);
    await task();
    await this.arm(time, completed);
  }
  async check(time: number, task: () => Promise<number | undefined>) {
    let completed: number | undefined;
    try {
      completed = await task();
    } finally {
      // Stale copies and failed checks are retried hourly, including after eviction.
      await this.arm(time, completed);
    }
  }
  private async arm(time: number, completed?: number) {
    const deadline = (completed ?? 0) + 26 * 3600000 + 1000;
    await this.storage.setAlarm(completed && deadline > time ? deadline : time + 3600000);
  }
}
