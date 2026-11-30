type Storage = { get(key: string): Promise<number | undefined>; put(key: string, value: number): Promise<void> };
export const backupCoordinatorId = "korzina-stable-backup-coordinator";
export class BackupCoordinator {
  private tail: Promise<void> = Promise.resolve();
  constructor(
    private readonly storage: Storage,
    private readonly task: (time: number) => Promise<void>,
  ) {}
  async run(time: number): Promise<void> {
    if (!Number.isSafeInteger(time) || time < 0) throw new Error("Invalid scheduled backup time");
    const run = this.tail
      .catch(() => {})
      .then(async () => {
        const completed = await this.storage.get("last-scheduled-backup");
        if (completed !== undefined && completed >= time) return;
        await this.task(time);
        await this.storage.put("last-scheduled-backup", time);
      });
    this.tail = run;
    await run;
  }
}
