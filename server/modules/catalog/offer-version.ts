import { ApiError } from "../../../src/shared/errors";
export function offerVersion(storage: DurableObjectStorage, now = Date.now()) {
  const state = storage.sql
    .exec<{ version: number; selection: number; boundary: number | null; until: number | null }>(
      `SELECT version,selection_version AS selection,
    (SELECT max(at) FROM (SELECT promo_starts_at AS at FROM variants UNION ALL SELECT promo_ends_at FROM variants UNION ALL SELECT starts_at FROM promo_offers UNION ALL SELECT ends_at FROM promo_offers) WHERE at<=?) AS boundary,
    (SELECT min(at) FROM (SELECT promo_starts_at AS at FROM variants UNION ALL SELECT promo_ends_at FROM variants UNION ALL SELECT starts_at FROM promo_offers UNION ALL SELECT ends_at FROM promo_offers) WHERE at>?) AS until
    FROM catalog_state WHERE id=1`,
      now,
      now,
    )
    .one();
  // Revisions include offer edits and usage; scheduled boundaries also change the public projection.
  const offers = storage.sql
    .exec<{ value: string | null }>(`SELECT group_concat(id || ':' || revision || ':' || used) AS value FROM
    (SELECT p.id,p.revision,(SELECT count(*) FROM promo_uses u WHERE u.offer_id=p.id AND u.released_at IS NULL) AS used FROM promo_offers p ORDER BY p.id)`)
    .one().value;
  const input = JSON.stringify([state.version, state.selection, state.boundary, offers]);
  let hash = 14695981039346656037n;
  for (const byte of new TextEncoder().encode(input)) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 1099511628211n);
  return { version: hash.toString(16), validUntil: state.until };
}
export function offerOffset(cursor: string | undefined, version: string) {
  if (!cursor) return 0;
  try {
    const value = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(cursor), (c) => c.charCodeAt(0))));
    if (value.version !== version) throw new ApiError("VERSION_CONFLICT", "Условия изменились. Обновите список.");
    if (Number.isSafeInteger(value.offset) && value.offset >= 0) return value.offset;
  } catch (error) {
    if (error instanceof ApiError) throw error;
  }
  throw new ApiError("VALIDATION", "Некорректная страница");
}
export const offerCursor = (offset: number, version: string) =>
  btoa(
    Array.from(new TextEncoder().encode(JSON.stringify({ offset, version })), (byte) => String.fromCharCode(byte)).join(
      "",
    ),
  );
