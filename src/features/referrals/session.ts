import { errorKind, HttpError } from "../../shared/http-error";
import { shopKey } from "../../shared/shop-api";
export type Attempt<T> = { key: string; input: T };
const key = (scope: string) => `korzina:referrals:${shopKey}:${scope}`;
export function readAttempt<T>(scope: string): Attempt<T> | undefined {
  try {
    const value = sessionStorage.getItem(key(scope));
    return value ? JSON.parse(value) : undefined;
  } catch {
    return undefined;
  }
}
export function storeAttempt<T>(scope: string, attempt?: Attempt<T>) {
  try {
    if (attempt) sessionStorage.setItem(key(scope), JSON.stringify(attempt));
    else sessionStorage.removeItem(key(scope));
  } catch {
    /* Same live attempt remains usable when storage is unavailable. */
  }
}
export function unknownResult(error: unknown) {
  return (
    (error instanceof HttpError && error.status === 429) || errorKind(error) === "retry" || !(error instanceof Error)
  );
}

export function clearReferralAttempts() {
  try {
    for (const name of Object.keys(sessionStorage))
      if (name.startsWith(`korzina:referrals:${shopKey}:accept:`)) sessionStorage.removeItem(name);
  } catch {
    /* No persistent operation in this browser. */
  }
}
