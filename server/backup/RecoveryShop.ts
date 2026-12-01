import { ApiError } from "../../src/shared/errors";
import { BackupShop } from "./BackupShop";
import { recoverLiveSnapshot, snapshotDigest } from "./recovery-snapshot";
import { createBackup } from "./service";
import { applyShopRecovery, prepareShopRecovery } from "./shop-recovery";
import { restoreShop, type Snapshot, snapshotShop } from "./snapshot";

type RecoveryLock = { operation: string; completed?: boolean };
export class RecoveryShop extends BackupShop {
  protected recoveryLock?: RecoveryLock;
  private recoveryTail: Promise<unknown> = Promise.resolve();
  private recoveryTask<T>(task: () => Promise<T>) {
    if (!this.ctx.id.equals(this.ctx.exports.Shop.idFromName("korzina-shop-recovery-coordinator")))
      throw new Error("Wrong recovery coordinator");
    const run = this.recoveryTail
      .catch(() => {})
      .then(async () => {
        try {
          return { ok: true as const, value: await task() };
        } catch (error) {
          return {
            ok: false as const,
            code: error instanceof ApiError ? error.code : ("INTERNAL" as const),
            message:
              error instanceof ApiError
                ? error.message
                : "Не удалось восстановить магазин. Проверьте копию и повторите подтверждённую операцию",
          };
        }
      });
    this.recoveryTail = run;
    return run;
  }
  prepareRecovery(shop: string, run: string, actor: string) {
    return this.recoveryTask(() => prepareShopRecovery(this.env, this.ctx.exports, shop, run, actor));
  }
  applyRecovery(shop: string, id: string, confirmation: string, actor: string) {
    return this.recoveryTask(() => applyShopRecovery(this.env, this.ctx.exports, shop, id, confirmation, actor));
  }
  createRecoveryBackup() {
    return this.recoveryTask(async () => {
      if (this.env.APP_ENV === "production")
        throw new ApiError("FORBIDDEN", "Ручная копия разрешена только на demo/preview");
      return { run: await createBackup(this.env, this.ctx.exports, new Date()) };
    });
  }

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.recoveryLock = await ctx.storage.get<RecoveryLock>("shop-recovery");
    });
  }
  backupSnapshot() {
    return snapshotShop(this.ctx.storage);
  }

  private checkRecoveryIdentity(shop: string) {
    if (!this.ctx.id.equals(this.ctx.exports.Shop.idFromName(shop))) throw new Error("Wrong recovery shop");
  }
  async beginShopRecovery(shop: string, operation: string, expected: string) {
    this.checkRecoveryIdentity(shop);
    const ok = await this.ctx.blockConcurrencyWhile(async () => {
      if (this.recoveryLock?.operation === operation) return true;
      if (this.recoveryBlocked || (await snapshotDigest(snapshotShop(this.ctx.storage))) !== expected) return false;
      this.recoveryLock = { operation };
      await this.ctx.storage.put("shop-recovery", this.recoveryLock);
      await this.ctx.storage.deleteAlarm();
      return true;
    });
    if (!ok) throw new ApiError("VERSION_CONFLICT", "Магазин изменился или уже восстанавливается");
  }
  async cancelShopRecovery(shop: string, operation: string) {
    this.checkRecoveryIdentity(shop);
    if (this.recoveryLock?.operation !== operation) return;
    this.recoveryLock = undefined;
    await this.ctx.storage.delete("shop-recovery");
    await this.recoveryFinished();
  }

  async restoreLiveShop(shop: string, operation: string, snapshot: Snapshot) {
    this.checkRecoveryIdentity(shop);
    if (this.recoveryLock?.operation !== operation) throw new Error("Recovery not confirmed");
    if (this.recoveryLock.completed) return;
    await this.ctx.blockConcurrencyWhile(async () => {
      restoreShop(this.ctx.storage, recoverLiveSnapshot(snapshot, snapshotShop(this.ctx.storage)));
      await this.ctx.storage.deleteAlarm();
    });
  }
  async finishShopRecovery(shop: string, operation: string) {
    this.checkRecoveryIdentity(shop);
    if (this.recoveryLock?.operation !== operation) return;
    this.recoveryLock = { operation, completed: true };
    await this.ctx.storage.put("shop-recovery", this.recoveryLock);
    await this.recoveryFinished();
  }
  protected async recoveryFinished() {}
  protected get recoveryBlocked() {
    return !!this.recoveryLock && !this.recoveryLock.completed;
  }
}
