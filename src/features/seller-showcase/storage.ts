import { type ExampleData, seed } from "./seed";
import { validateData } from "./validate-data";

export const exampleKey = "korzina:showcase:seller:example";
const format = 3;
export type Example = ExampleData & { format: number; generation: string; startedAt: number };
export const refreshed = "Учебный пример обновлён. Можно попробовать заново";
export const restarted = "Учебный пример начат заново";
export const storageError = "Не удаётся сохранить пример в этом браузере";
export const upgradeError = "Обновите страницу, чтобы продолжить";
class ExampleError extends Error {}
function fresh(): Example {
  const now = Date.now();
  return { ...seed(now), format, generation: crypto.randomUUID(), startedAt: now };
}
function valid(value: unknown, expectedFormat = format): value is Example {
  if (!value || typeof value !== "object") return false;
  const v = value as Example;
  return (
    v.format === expectedFormat &&
    typeof v.generation === "string" &&
    /^[a-f0-9-]{36}$/u.test(v.generation) &&
    Number.isFinite(v.startedAt) &&
    validateData(v)
  );
}
// All commands and reset use the same origin lock. Generation is checked again
// inside it immediately before the synchronous, atomic localStorage replacement.
export class ExampleStore {
  generation?: string;
  notice = "";
  constructor(private readonly storage: Pick<Storage, "getItem" | "setItem">) {}
  async open(): Promise<Example> {
    return this.lock(() => this.read());
  }
  read(): Example {
    let raw: string | null;
    try {
      raw = this.storage.getItem(exampleKey);
    } catch {
      throw new ExampleError(storageError);
    }
    let value: unknown;
    try {
      value = raw ? JSON.parse(raw) : undefined;
    } catch {
      /* A corrupt snapshot is replaced as a whole. */
    }
    if (value && typeof value === "object" && "format" in value && Number(value.format) > format)
      throw new ExampleError(upgradeError);
    if (valid(value, 1) || valid(value, 2)) {
      const legacyFormat = value.format;
      const next = seed(value.startedAt);
      const upgraded: Example = {
        ...value,
        format,
        generation: crypto.randomUUID(),
        orders: [
          ...value.orders.map((order, i) => ({
            ...order,
            receiving: next.orders[i].receiving,
            fulfillment: next.orders[i].fulfillment,
            readyForPickup: next.orders[i].receiving.mode === "pickup" && order.readyForPickup,
            time:
              legacyFormat === 1
                ? {
                    ...order.time,
                    date: order.time?.date ?? next.orders[i].time?.date ?? "",
                    slotId: next.orders[i].time?.slotId,
                  }
                : order.time,
          })),
          ...next.orders.slice(value.orders.length),
        ],
      };
      this.write(upgraded);
      value = upgraded;
      this.notice = "Учебный пример дополнен. Ваши изменения сохранены";
    }
    let replaced = false;
    if (!valid(value)) {
      replaced = true;
      value = fresh();
      this.write(value as Example);
      this.notice = raw ? refreshed : "Попробуйте кабинет — изменения видны только вам";
    }
    const current = value as Example;
    if (!replaced && this.generation && this.generation !== current.generation) this.notice = restarted;
    this.generation = current.generation;
    return current;
  }
  private write(value: Example) {
    try {
      this.storage.setItem(exampleKey, JSON.stringify(value));
    } catch {
      throw new ExampleError(storageError);
    }
  }
  async command<T>(generation: string, apply: (value: Example) => T): Promise<T> {
    return this.lock(() => {
      const value = this.read();
      if (value.generation !== generation) throw new ExampleError(restarted);
      const result = apply(value);
      this.write(value);
      return result;
    });
  }
  async reset() {
    return this.lock(() => {
      let raw: string | null;
      try {
        raw = this.storage.getItem(exampleKey);
      } catch {
        throw new ExampleError(storageError);
      }
      try {
        if (raw && Number(JSON.parse(raw).format) > format) throw new ExampleError(upgradeError);
      } catch (error) {
        if (error instanceof ExampleError) throw error;
      }
      const value = fresh();
      this.write(value);
      this.generation = value.generation;
      this.notice = "";
      return value;
    });
  }
  private lock<T>(operation: () => T): Promise<T> {
    if (!navigator.locks) return Promise.reject(new ExampleError(storageError));
    return navigator.locks.request("korzina:showcase:seller:write", operation);
  }
}
let instance: ExampleStore | undefined;
export function exampleStore() {
  if (!instance)
    instance = new ExampleStore({
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    });
  return instance;
}
