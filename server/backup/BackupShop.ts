import { DurableObject } from "cloudflare:workers";
import type { AuthSecrets } from "../auth/config";
import { BackupAlerts } from "./alerts";
import { BackupCoordinator, BackupWatchdog, backupCoordinatorId } from "./coordinator";
import { checkBackupHealth, monitoredBackup } from "./service";

export class BackupShop extends DurableObject<Env & AuthSecrets> {
  private readonly alerts = new BackupAlerts(this.env, this.ctx.storage);
  private readonly backupWatchdog = new BackupWatchdog(this.ctx.storage);
  private readonly backupCoordinator = new BackupCoordinator(
    this.ctx.storage,
    (time) =>
      this.backupWatchdog.backup(Date.now(), time, () =>
        monitoredBackup(this.env, this.ctx.exports, this.alerts, time),
      ),
    (time) => checkBackupHealth(this.env, this.alerts, time),
  );
  private requireCoordinator() {
    if (this.env.APP_ENV !== "production" || !this.ctx.id.equals(this.ctx.exports.Shop.idFromName(backupCoordinatorId)))
      throw new Error("Wrong backup coordinator");
  }
  async scheduledBackup(time: number) {
    this.requireCoordinator();
    await this.backupWatchdog.ensure(Date.now());
    await this.backupCoordinator.run(time);
  }
  async checkBackupFreshness(time: number) {
    this.requireCoordinator();
    await this.backupWatchdog.check(time, async () => {
      await this.backupCoordinator.check(time);
      return Number(await this.ctx.storage.get<string>("backup-last-completed")) || undefined;
    });
  }
  protected async handleBackupWatchdog() {
    if (!this.ctx.id.equals(this.ctx.exports.Shop.idFromName(backupCoordinatorId))) return false;
    await this.checkBackupFreshness(Date.now());
    return true;
  }
}
