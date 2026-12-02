export type Attempt<I> = { input: I; key: string; retryAt?: number };
export const keyFor = (scope: string) =>
  scope.startsWith("seller:") ? "korzina:favorite:seller" : "korzina:favorite:buyer";
export function recalled<I>(scope: string): Attempt<I> | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(keyFor(scope)) ?? "null");
    if (saved?.scope === scope && typeof saved.key === "string" && saved.input) return saved;
    if (saved) clearFavoriteAttempt(scope);
  } catch {}
}
export function clearFavoriteAttempt(scope = "buyer") {
  try {
    sessionStorage.removeItem(keyFor(scope));
  } catch {}
}
