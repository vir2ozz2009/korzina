import { ApiError } from "../../../src/shared/errors";
import { issueReferralOffer } from "./issue";
import { readReferralProgram } from "./program";
export function referralLink(storage: DurableObjectStorage, customer: string) {
  storage.sql.exec(
    "INSERT INTO referral_links(token,customer) VALUES(?,?) ON CONFLICT(customer) DO NOTHING",
    crypto.randomUUID(),
    customer,
  );
  return storage.sql.exec<{ token: string }>("SELECT token FROM referral_links WHERE customer=?", customer).one().token;
}
// Executed inside the Shop command transaction: checkout and settings changes cannot interleave.
export function acceptReferral(
  storage: DurableObjectStorage,
  customer: string,
  token: string,
  expectedVersion: number,
  available: boolean,
) {
  const link = storage.sql
    .exec<{ customer: string }>("SELECT customer FROM referral_links WHERE token=?", token)
    .toArray()[0];
  if (!link) throw new ApiError("NOT_FOUND", "Приглашение недоступно");
  if (link.customer === customer) throw new ApiError("VALIDATION", "Нельзя пригласить себя");
  const previous = storage.sql
    .exec<{ id: string; inviter: string; discount_minor: number }>(
      "SELECT id,inviter,discount_minor FROM referrals WHERE friend=?",
      customer,
    )
    .toArray()[0];
  if (previous) {
    if (previous.inviter !== link.customer) throw new ApiError("VALIDATION", "Вы уже участвуете по приглашению");
    return { id: previous.id, discountMinor: previous.discount_minor };
  }
  const program = readReferralProgram(storage);
  if (!available || !program.active || !program.terms)
    throw new ApiError("FEATURE_DISABLED", "Приглашения пока недоступны");
  if (program.version !== expectedVersion)
    throw new ApiError("VERSION_CONFLICT", "Условия обновились. Проверьте скидку", program);
  if (
    storage.sql.exec("SELECT 1 FROM orders WHERE customer=? AND status<>'cancelled' LIMIT 1", customer).toArray().length
  )
    throw new ApiError("VALIDATION", "Приглашение доступно новым покупателям");
  const id = crypto.randomUUID(),
    now = Date.now();
  const offer = issueReferralOffer(storage, id, "friend", customer, program.terms.discountMinor, now);
  const { ordinal } = storage.sql
    .exec<{ ordinal: number }>(
      "SELECT COALESCE(MAX(ordinal),0)+1 AS ordinal FROM referrals WHERE inviter=?",
      link.customer,
    )
    .one();
  storage.sql.exec(
    "INSERT INTO referrals(id,inviter,friend,ordinal,accepted_at,program_version,discount_minor,reward_minor,friend_offer) VALUES(?,?,?,?,?,?,?,?,?)",
    id,
    link.customer,
    customer,
    ordinal,
    now,
    program.version,
    program.terms.discountMinor,
    program.terms.rewardMinor,
    offer,
  );
  return { id, discountMinor: program.terms.discountMinor };
}
