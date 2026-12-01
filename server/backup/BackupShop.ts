import { DurableObject } from "cloudflare:workers";
import type { AuthSecrets } from "../auth/config";
import { BackupAlerts } from "./alerts";
import { BackupCoordinator, backupCoordinatorId } from "./coordinator";
import { checkBackupHealth, monitoredBackup } from "./service";

export class BackupShop extends DurableObject<Env & AuthSecrets> {
  private readonly alerts = new BackupAlerts(this.env, this.ctx.storage);
  private readonly backupCoordinator = new BackupCoordinator(
    this.ctx.storage,
    (time) => monitoredBackup(this.env, this.ctx.exports, this.alerts, time),
    (time) => checkBackupHealth(this.env, this.alerts, time),
  );
  private requireCoordinator() {
    if (this.env.APP_ENV !== "production" || !this.ctx.id.equals(this.ctx.exports.Shop.idFromName(backupCoordinatorId)))
      throw new Error("Wrong backup coordinator");
  }
  async scheduledBackup(time: number) {
    this.requireCoordinator();
    await this.backupCoordinator.run(time);
  }
  async checkBackupFreshness(time: number) {
    this.requireCoordinator();
    await this.backupCoordinator.check(time);
  }
}
