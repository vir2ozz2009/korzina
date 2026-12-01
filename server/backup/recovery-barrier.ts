import { ApiError } from "../../src/shared/errors";

// Admission is synchronous; draining never uses blockConcurrencyWhile, since admitted
// callbacks must remain able to resume after network I/O and finish their effects.
export class RecoveryBarrier {
  stopped = false;
  private active = 0;
  private drained?: () => void;
  assertAvailable() {
    if (this.stopped) throw new ApiError("AUTH_UNAVAILABLE", "Магазин восстанавливается");
  }
  run<T>(task: () => Promise<T>): Promise<T> {
    this.assertAvailable();
    return this.hold(task);
  }
  private async hold<T>(task: () => Promise<T>): Promise<T> {
    this.active++;
    try {
      return await task();
    } finally {
      if (--this.active === 0) this.drained?.();
    }
  }
  async stop() {
    this.stopped = true;
    if (this.active)
      await new Promise<void>((resolve) => {
        this.drained = resolve;
      });
  }
  open() {
    this.stopped = false;
    this.drained = undefined;
  }
  context(ctx: DurableObjectState): DurableObjectState {
    return new Proxy(ctx, {
      get: (target, key) => {
        if (key === "waitUntil") return (promise: Promise<unknown>) => target.waitUntil(this.hold(() => promise));
        const value = Reflect.get(target, key, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  }
}
