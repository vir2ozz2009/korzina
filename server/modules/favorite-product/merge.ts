import { decodeChoice, effectiveChoice, persistChoice } from "./projection";

export function mergeFavoriteProduct(storage: DurableObjectStorage, source: string, target: string) {
  const rows = storage.sql
    .exec<{ customer: string; revision: number; state: string }>(
      "SELECT customer,revision,state FROM favorite_product_choices WHERE customer IN (?,?)",
      source,
      target,
    )
    .toArray();
  const fromRow = rows.find(({ customer }) => customer === source);
  if (fromRow) {
    const now = Date.now();
    const from = effectiveChoice(decodeChoice(fromRow), now);
    const to = effectiveChoice(decodeChoice(rows.find(({ customer }) => customer === target)), now);
    persistChoice(storage, target, {
      ...(to.current || to.future ? to : from),
      revision: Math.max(from.revision, to.revision) + 1,
      changeAllowedAt: Math.max(from.changeAllowedAt ?? 0, to.changeAllowedAt ?? 0) || null,
      event: { action: "merge", reason: null, at: now },
    });
    storage.sql.exec("DELETE FROM favorite_product_choices WHERE customer=?", source);
  }
  storage.sql.exec("UPDATE favorite_product_purchases SET customer=? WHERE customer=?", target, source);
}
