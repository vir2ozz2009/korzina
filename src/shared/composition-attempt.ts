import { buyerCompositionSave } from "./contracts/order-changes";
import { shopKey } from "./shop-api";

export type CompositionAttempt = {
  key: string;
  body: ReturnType<typeof buyerCompositionSave.parse>;
  startedAt: number;
};
const prefix = "korzina:composition-attempt:";
const key = (number: number) => `${prefix}${shopKey}:${number}`;
export function readCompositionAttempt(number: number): CompositionAttempt | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(key(number)) ?? "null") as CompositionAttempt | null;
    if (
      value &&
      typeof value.key === "string" &&
      Date.now() - value.startedAt < 86_400_000 &&
      buyerCompositionSave.safeParse(value.body).success
    )
      return value;
    sessionStorage.removeItem(key(number));
  } catch {
    /* Browser storage is optional. */
  }
}
export function storeCompositionAttempt(number: number, attempt?: CompositionAttempt) {
  try {
    if (attempt) sessionStorage.setItem(key(number), JSON.stringify(attempt));
    else sessionStorage.removeItem(key(number));
  } catch {
    /* The open editor retains its attempt in memory. */
  }
}
export function clearCompositionAttempts() {
  try {
    for (const name of Object.keys(sessionStorage)) if (name.startsWith(prefix)) sessionStorage.removeItem(name);
  } catch {
    /* Browser storage is optional. */
  }
}
