type Attempt = { key: string; path: string; program?: "cashback" | "favorite" | "regular" | "friends"; body: unknown };
const prefix = "korzina:promo-command:";
const memory = new Map<string, Attempt>();
export function readR7Attempt(scope: string): Attempt | undefined {
  for (const key of memory.keys()) if (key !== scope) memory.delete(key);
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith(prefix) && key !== prefix + scope) sessionStorage.removeItem(key);
    const value = JSON.parse(sessionStorage.getItem(prefix + scope) ?? "null") ?? memory.get(scope);
    return value &&
      typeof value.key === "string" &&
      typeof value.path === "string" &&
      value.body &&
      (!value.program || ["cashback", "favorite", "regular", "friends"].includes(value.program))
      ? value
      : undefined;
  } catch {
    return memory.get(scope);
  }
}
export function storeR7Attempt(scope: string, value?: Attempt) {
  if (value) memory.set(scope, value);
  else memory.delete(scope);
  try {
    if (value) sessionStorage.setItem(prefix + scope, JSON.stringify(value));
    else sessionStorage.removeItem(prefix + scope);
  } catch {
    /* Session recovery is optional when storage is unavailable. */
  }
}

export function promoAttempt(scope: string, path: string, body: unknown) {
  const stored = readR7Attempt(scope);
  if (stored) return { path: stored.path, key: stored.key, body: stored.body };
  const next = { path, key: crypto.randomUUID(), body };
  storeR7Attempt(scope, next);
  return next;
}
