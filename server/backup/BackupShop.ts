import { DurableObject } from "cloudflare:workers";
import { BackupCoordinator, backupCoordinatorId } from "./coordinator";
import { scheduledBackup } from "./service";

export class BackupShop extends DurableObject<Env> {
  private readonly backupCoordinator = new BackupCoordinator(this.ctx.storage, (time) =>
    scheduledBackup(this.env, this.ctx.exports, time),
  );

  async scheduledBackup(time: number) {
    if (this.env.APP_ENV !== "production" || !this.ctx.id.equals(this.ctx.exports.Shop.idFromName(backupCoordinatorId)))
      throw new Error("Wrong backup coordinator");
    await this.backupCoordinator.run(time);
  }
}
