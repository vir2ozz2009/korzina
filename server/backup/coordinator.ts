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
