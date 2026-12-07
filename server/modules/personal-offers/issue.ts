import type { PersonalOfferInput } from "../../../src/shared/contracts/personal-offer";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { ApiError } from "../../../src/shared/errors";
import { readOffer, writeOffer } from "../promo/offers";

import { promoResult, queuePersonalOffer } from "./notification";

export function personalTerms(input: PersonalOfferInput, code?: string): PromoTerms {
  return {
    name: "Личная скидка",
    kind: input.kind,
    code,
    discount: input.discount,
    scope: input.scope,
    minimumMinor: input.minimumMinor || undefined,
    confirmed: true,
    personalLimit: input.goal === "next" ? 1 : undefined,
    throughDate: input.throughDate ?? undefined,
    publicInCart: false,
  };
}

export function issuePersonalOffer(
  storage: DurableObjectStorage,
  input: PersonalOfferInput,
  actor: string,
  timeZone?: string,
  bot?: string,
) {
  const recipient = storage.sql
    .exec<{ subject: string }>(
      "SELECT subject FROM customer_refs WHERE id=? AND EXISTS(SELECT 1 FROM orders WHERE customer=customer_refs.subject)",
      input.recipientId,
    )
    .toArray()[0];
  if (!recipient) throw new ApiError("NOT_FOUND", "Покупатель не найден");
  if (!recipient.subject.startsWith("telegram:"))
    throw new ApiError("VALIDATION", "Личные предложения доступны после входа покупателя через Telegram");
  if (input.goal === "permanent") {
    const active = storage.sql
      .exec<{ id: string }>(
        `SELECT p.id FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id WHERE l.customer=? AND l.goal='permanent' AND p.state='published' AND (p.ends_at IS NULL OR p.ends_at>?)`,
        recipient.subject,
        Date.now(),
      )
      .toArray();
    if (input.replaceId) {
      if (active.length !== 1 || active[0].id !== input.replaceId)
        throw new ApiError("VERSION_CONFLICT", "Данные изменились. Проверьте условия ещё раз");
      const previous = readOffer(storage, input.replaceId);
      if (previous.revision !== input.expectedRevision || previous.status !== "active")
        throw new ApiError("VERSION_CONFLICT", "Данные изменились. Проверьте условия ещё раз");
      writeOffer(storage, input.replaceId, { action: "disable", revision: previous.revision }, actor, timeZone);
    } else if (active.length) throw new ApiError("VERSION_CONFLICT", "У покупателя уже есть постоянная скидка");
  }
  let code: string | undefined;
  if (input.kind === "code") {
    do {
      code = crypto.randomUUID().replaceAll("-", "").toUpperCase();
    } while (storage.sql.exec("SELECT 1 FROM promo_offers WHERE code=? LIMIT 1", code).toArray().length);
  }
  const terms = personalTerms(input, code);
  const offer = writeOffer(storage, undefined, { action: "publish", revision: 0, terms }, actor, timeZone);
  storage.sql.exec(
    "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES(?,?,?,?)",
    offer.id,
    recipient.subject,
    input.goal,
    Date.now(),
  );
  storage.sql.exec(
    "INSERT INTO personal_offer_events(id,offer_id,event,actor,created_at) VALUES(?,?,?,?,?)",
    crypto.randomUUID(),
    offer.id,
    "issued",
    actor,
    Date.now(),
  );
  if (input.replaceId)
    storage.sql.exec(
      "INSERT INTO personal_offer_events(id,offer_id,event,actor,created_at,related_offer_id) VALUES(?,?,?,?,?,?)",
      crypto.randomUUID(),
      input.replaceId,
      "replaced",
      actor,
      Date.now(),
      offer.id,
    );
  queuePersonalOffer(storage, offer.id, recipient.subject, input.notifyTelegram !== false, bot);
  return { ...offer, notification: promoResult(storage, offer.id) };
}
