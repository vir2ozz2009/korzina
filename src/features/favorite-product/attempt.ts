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
export function observeFavoriteScope(role: "seller" | "buyer", scope: string) {
  try {
    const k = "korzina:favorite-scope:" + role;
    const old = sessionStorage.getItem(k);
    sessionStorage.setItem(k, scope);
    if (old && old !== scope) {
      clearFavoriteAttempt(role + ":");
      return true;
    }
  } catch {}
  return false;
}
const generation = new Map<string, number>();
export const favoriteSessionGeneration = (scope: string) => generation.get(keyFor(scope)) ?? 0;
export function clearFavoriteAttempt(scope = "buyer") {
  generation.set(keyFor(scope), favoriteSessionGeneration(scope) + 1);
  try {
    sessionStorage.removeItem(keyFor(scope));
  } catch {}
}
