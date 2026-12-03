import { ApiError } from "../../../src/shared/errors";
export function invitationPreview(storage: DurableObjectStorage, token: string, customer?: string) {
  const link = storage.sql
    .exec<{ customer: string }>("SELECT customer FROM referral_links WHERE token=?", token)
    .toArray()[0];
  if (!link) throw new ApiError("NOT_FOUND", "Приглашение недоступно");
  const accepted = customer
    ? storage.sql
        .exec<{ inviter: string; discount_minor: number }>(
          "SELECT inviter,discount_minor FROM referrals WHERE friend=?",
          customer,
        )
        .toArray()[0]
    : undefined;
  if (link.customer === customer) return { reason: "Нельзя пригласить себя", accepted: null };
  if (accepted)
    return accepted.inviter === link.customer
      ? { reason: null, accepted: { discountMinor: accepted.discount_minor } }
      : { reason: "Вы уже участвуете по приглашению", accepted: null };
  if (
    customer &&
    storage.sql.exec("SELECT 1 FROM orders WHERE customer=? AND status<>'cancelled' LIMIT 1", customer).toArray().length
  )
    return { reason: "Приглашение доступно новым покупателям", accepted: null };
  return { reason: null, accepted: null };
}
