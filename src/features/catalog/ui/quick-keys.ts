export type QuickKey = "repeat" | "cashback" | "favoriteProduct" | "favorites" | "regular";
export type QuickInput = {
  lastCompleted: boolean;
  cashback: { status: string; availableMinor: number } | undefined;
  favoriteProductPublished: boolean;
  favorites: number;
  regular: { enabled: boolean; active: boolean } | undefined;
};

/** HOME-QUICK §2.3: fixed order; the row exists only with two or more buttons. */
export function quickKeys(input: QuickInput): QuickKey[] {
  const keys: QuickKey[] = [];
  if (input.lastCompleted) keys.push("repeat");
  if (input.cashback?.status === "active" && input.cashback.availableMinor > 0) keys.push("cashback");
  if (input.favoriteProductPublished) keys.push("favoriteProduct");
  if (input.favorites > 0) keys.push("favorites");
  if (input.regular?.enabled && input.regular.active) keys.push("regular");
  return keys.length >= 2 ? keys : [];
}
