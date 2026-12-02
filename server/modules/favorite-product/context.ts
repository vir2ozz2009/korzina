import { shopTimeZoneSql } from "../../shop/time-zone";

export function sellerFavoriteContext(storage: DurableObjectStorage, ids: string[]) {
  if (!ids.length) return favoriteShopContext(storage);
  const { names, ...context } = storage.sql
    .exec<{ currency: string; timeZone: string; names: string }>(
      `SELECT s.currency, ${shopTimeZoneSql} AS timeZone, (SELECT json_group_object(p.id,p.name) FROM json_each(?) AS j JOIN products AS p ON p.id=j.value) AS names FROM catalog_state s WHERE s.id=1`,
      JSON.stringify(ids),
    )
    .one();
  return { ...context, selectedNames: JSON.parse(names) as Record<string, string> };
}
export function favoriteShopContext(storage: DurableObjectStorage) {
  return storage.sql
    .exec<{ currency: string; timeZone: string }>(
      `SELECT s.currency, ${shopTimeZoneSql} AS timeZone FROM catalog_state s WHERE s.id=1`,
    )
    .one();
}
