import { z } from "zod";
import type { ReferralStatus } from "../../../src/shared/contracts/referrals";
import { ApiError } from "../../../src/shared/errors";
import type { Seller } from "../../auth/roles";

const cursorSchema = z.strictObject({ at: z.number().int().nonnegative(), id: z.uuid() });
export function referralHistory(
  storage: DurableObjectStorage,
  customer: string | null,
  cursor?: string,
  seller?: Seller,
) {
  const revision = storage.sql
    .exec<{ revision: string }>(
      `SELECT COUNT(*)||':'||COALESCE(MAX(accepted_at),0)||':'||COUNT(reward_offer)||':'||COALESCE((SELECT value FROM settings WHERE key='seller_orders_revision'),'0') AS revision FROM referrals WHERE (? IS NULL OR inviter=?)`,
      customer,
      customer,
    )
    .one().revision;
  let after: z.infer<typeof cursorSchema> | undefined;
  if (cursor)
    try {
      after = cursorSchema.parse(JSON.parse(cursor));
      const owned = storage.sql
        .exec(
          "SELECT 1 FROM referrals WHERE id=? AND accepted_at=? AND (? IS NULL OR inviter=?)",
          after.id,
          after.at,
          customer,
          customer,
        )
        .toArray().length;
      if (!owned) throw new Error();
    } catch {
      throw new ApiError("VERSION_CONFLICT", "Список обновился");
    }
  const rows = storage.sql
    .exec<{
      id: string;
      ordinal: number;
      accepted_at: number;
      reward_minor: number;
      reward_order: number | null;
      reward_offer: string | null;
      working: number;
      recipientId: string | null;
    }>(
      `SELECT r.id,r.ordinal,r.accepted_at,r.reward_minor,r.reward_order,r.reward_offer,c.id AS recipientId,
    EXISTS(SELECT 1 FROM orders o WHERE o.customer=r.friend AND o.created_at>=r.accepted_at AND o.status IN ('placed','accepted','ready','handed')) AS working
    FROM referrals r LEFT JOIN customer_refs c ON c.subject=r.friend WHERE (? IS NULL OR r.inviter=?)
    AND (? IS NULL OR r.accepted_at<? OR (r.accepted_at=? AND r.id>?)) ORDER BY r.accepted_at DESC,r.id LIMIT 11`,
      customer,
      customer,
      after?.at ?? null,
      after?.at ?? null,
      after?.at ?? null,
      after?.id ?? "",
    )
    .toArray();
  const last = rows[9];
  const orders = seller && (seller.role === "owner" || seller.permissions.includes("orders"));
  return {
    revision,
    items: rows.slice(0, 10).map((r) => ({
      id: r.id,
      name: seller ? `Покупатель ${r.ordinal}` : `Друг ${r.ordinal}`,
      status: (r.reward_offer ? "Награда получена" : r.working ? "Друг оформил заказ" : "Ждём заказ") as ReferralStatus,
      rewardMinor: r.reward_minor,
      ...(orders ? { recipientId: r.recipientId, order: r.reward_order } : {}),
    })),
    nextCursor: rows.length > 10 && last ? JSON.stringify({ at: last.accepted_at, id: last.id }) : null,
  };
}
export function referralSummary(
  storage: DurableObjectStorage,
  money: boolean,
): { invited: number; purchases: number; rewards: number; issuedMinor?: number; usedMinor?: number } {
  const counts = storage.sql
    .exec<{ invited: number; purchases: number; rewards: number }>(
      "SELECT COUNT(*) AS invited,COUNT(reward_order) AS purchases,COUNT(reward_offer) AS rewards FROM referrals",
    )
    .one();
  if (!money) return counts;
  const amounts = storage.sql
    .exec<{ issuedMinor: number; usedMinor: number }>(`SELECT
    COALESCE((SELECT SUM(discount_minor)+SUM(CASE WHEN reward_offer IS NOT NULL THEN reward_minor ELSE 0 END) FROM referrals),0) AS issuedMinor,
    COALESCE((SELECT SUM(u.amount_minor) FROM referral_offer_origins r JOIN promo_uses u ON u.offer_id=r.offer_id WHERE u.released_at IS NULL),0) AS usedMinor`)
    .one();
  return { ...counts, ...amounts };
}
