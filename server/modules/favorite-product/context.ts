import { shopTimeZoneSql } from "../../shop/time-zone";

export function favoriteShopContext(storage: DurableObjectStorage) {
  return storage.sql
    .exec<{ currency: string; timeZone: string }>(
      `SELECT s.currency, ${shopTimeZoneSql} AS timeZone FROM catalog_state s WHERE s.id=1`,
    )
    .one();
}
