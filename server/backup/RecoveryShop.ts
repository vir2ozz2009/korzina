import { ApiError } from "../../src/shared/errors";
import { BackupShop } from "./BackupShop";
import { RecoveryBarrier } from "./recovery-barrier";
import { recoverLiveSnapshot, snapshotDigest } from "./recovery-snapshot";
import { createBackup } from "./service";
import { applyShopRecovery, prepareShopRecovery } from "./shop-recovery";
import { restoreShop, type Snapshot, snapshotShop } from "./snapshot";

type RecoveryLock = { operation: string; completed?: boolean };
export class RecoveryShop extends BackupShop {
  protected recoveryLock?: RecoveryLock;
  private readonly recoveryBarrier = new RecoveryBarrier();
  protected readonly activityContext = this.recoveryBarrier.context(this.ctx);
  private recoveryBeginning?: { operation: string; task: Promise<void> };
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
      if (this.recoveryLock && !this.recoveryLock.completed) await this.recoveryBarrier.stop();
    });
  }
  backupSnapshot() {
    return snapshotShop(this.ctx.storage);
  }

  private checkRecoveryIdentity(shop: string) {
    if (!this.ctx.id.equals(this.ctx.exports.Shop.idFromName(shop))) throw new Error("Wrong recovery shop");
  }
  shopRecoveryStatus(shop: string, operation: string) {
    this.checkRecoveryIdentity(shop);
    return { active: this.recoveryLock?.operation === operation && !this.recoveryLock.completed };
  }
  async beginShopRecovery(shop: string, operation: string, expected: string) {
    this.checkRecoveryIdentity(shop);
    if (this.recoveryLock?.operation === operation) return { resumed: true };
    if (this.recoveryBeginning?.operation === operation) {
      await this.recoveryBeginning.task;
      return { resumed: true };
    }
    if (this.recoveryBlocked) throw new ApiError("VERSION_CONFLICT", "Магазин уже восстанавливается");
    const task = (async () => {
      await this.recoveryBarrier.stop();
      try {
        const matches = await this.ctx.blockConcurrencyWhile(async () => {
          if ((await snapshotDigest(snapshotShop(this.ctx.storage))) !== expected) return false;
          const lock = { operation };
          await this.ctx.storage.put("shop-recovery", lock);
          this.recoveryLock = lock;
          await this.ctx.storage.deleteAlarm();
          for (const socket of this.ctx.getWebSockets())
            if (socket.readyState === WebSocket.OPEN) socket.close(1008, "Shop recovery");
          return true;
        });
        if (!matches) throw new ApiError("VERSION_CONFLICT", "Магазин изменился");
      } finally {
        if (!this.recoveryLock || this.recoveryLock.completed) this.recoveryBarrier.open();
      }
    })();
    this.recoveryBeginning = { operation, task };
    try {
      await task;
      return { resumed: false };
    } finally {
      this.recoveryBeginning = undefined;
    }
  }
  async cancelShopRecovery(shop: string, operation: string) {
    this.checkRecoveryIdentity(shop);
    if (this.recoveryLock?.operation !== operation) return;
    this.recoveryLock = undefined;
    await this.ctx.storage.delete("shop-recovery");
    await this.recoveryFinished();
    this.recoveryBarrier.open();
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
    this.recoveryBarrier.open();
  }
  protected async recoveryFinished() {}
  protected assertShopAvailable() {
    if (this.recoveryBlocked) throw new ApiError("AUTH_UNAVAILABLE", "Магазин восстанавливается");
  }
  protected shopActivity<T>(task: () => Promise<T>): Promise<T> {
    this.assertShopAvailable();
    return this.recoveryBarrier.run(task);
  }
  protected shopFetch(task: () => Promise<Response>): Promise<Response> {
    if (this.recoveryBlocked)
      return Promise.resolve(
        Response.json({ error: { code: "AUTH_UNAVAILABLE", message: "Магазин восстанавливается" } }, { status: 503 }),
      );
    return this.shopActivity(task);
  }
  protected get recoveryBlocked() {
    return this.recoveryBarrier.stopped || (!!this.recoveryLock && !this.recoveryLock.completed);
  }
}
