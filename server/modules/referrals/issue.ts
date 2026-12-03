import { writeOffer } from "../promo/offers";
export function issueReferralOffer(
  storage: DurableObjectStorage,
  invitation: string,
  side: "friend" | "reward",
  customer: string,
  amount: number,
  now = Date.now(),
) {
  const existing = storage.sql
    .exec<{ offer_id: string }>(
      "SELECT offer_id FROM referral_offer_origins WHERE invitation=? AND side=?",
      invitation,
      side,
    )
    .toArray()[0];
  if (existing) return existing.offer_id;
  storage.sql.exec(
    "INSERT INTO buyer_order_revisions(customer_ref,customer,revision) VALUES(?,?,0) ON CONFLICT(customer) DO NOTHING",
    crypto.randomUUID(),
    customer,
  );
  const offer = writeOffer(
    storage,
    undefined,
    {
      action: "publish",
      revision: 0,
      terms: {
        name: "За приглашение",
        kind: "automatic",
        discount: { type: "fixed", value: amount },
        scope: { type: "all" },
        confirmed: true,
        personalLimit: 1,
        publicInCart: false,
      },
    },
    "referral",
    undefined,
    now,
  );
  storage.sql.exec(
    "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at,source) VALUES(?,?,'next',?,'referral')",
    offer.id,
    customer,
    now,
  );
  storage.sql.exec(
    "INSERT INTO personal_offer_events(id,offer_id,event,actor,created_at) VALUES(?,?,'issued','referral',?)",
    crypto.randomUUID(),
    offer.id,
    now,
  );
  storage.sql.exec(
    "INSERT INTO referral_offer_origins(offer_id,invitation,side) VALUES(?,?,?)",
    offer.id,
    invitation,
    side,
  );
  return offer.id;
}
