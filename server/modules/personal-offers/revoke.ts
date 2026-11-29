import { ApiError } from "../../../src/shared/errors";
import { readOffer, writeOffer } from "../promo/offers";

export function revokePersonalOffer(
  storage: DurableObjectStorage,
  id: string,
  expectedRevision: number,
  actor: string,
  timeZone?: string,
) {
  const row = storage.sql
    .exec<{ goal: string; used: number }>(
      `SELECT l.goal,(SELECT COUNT(*) FROM promo_uses u WHERE u.offer_id=l.offer_id AND u.released_at IS NULL) AS used FROM personal_offer_links l WHERE l.offer_id=?`,
      id,
    )
    .toArray()[0];
  if (!row) throw new ApiError("NOT_FOUND", "Предложение не найдено");
  const offer = readOffer(storage, id);
  if (offer.revision !== expectedRevision)
    throw new ApiError("VERSION_CONFLICT", "Данные изменились. Проверьте условия ещё раз");
  if (offer.status !== "active" || (row.goal === "next" && row.used > 0))
    throw new ApiError("VERSION_CONFLICT", "Предложение уже недоступно");
  const updated = writeOffer(storage, id, { action: "disable", revision: offer.revision }, actor, timeZone);
  storage.sql.exec(
    "INSERT INTO personal_offer_events(id,offer_id,event,actor,created_at) VALUES(?,?,?,?,?)",
    crypto.randomUUID(),
    id,
    "revoked",
    actor,
    Date.now(),
  );
  return updated;
}
