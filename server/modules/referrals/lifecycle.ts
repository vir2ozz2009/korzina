import type { OrderStage } from "../../../src/shared/contracts/buyer-order";
import type { OrderSnapshot } from "../../../src/shared/contracts/checkout";
import { subtractMinor } from "../../../src/shared/money";
import type { OrderFinance } from "../checkout/order-refund";
import { orderRevenue } from "../seller-sales/revenue";
import { issueReferralOffer } from "./issue";
// Shares the order transaction; issuing a reward never depends on the cashback feature or snapshot.
export function syncReferralReward(
  storage: DurableObjectStorage,
  row: { number: number; customer: string; created_at: number },
  snapshot: OrderSnapshot,
  finance: OrderFinance,
  stage: OrderStage,
  now: number,
) {
  if (stage !== "completed") return;
  const invitation = storage.sql
    .exec<{ id: string; inviter: string; reward_minor: number; accepted_at: number }>(
      "SELECT id,inviter,reward_minor,accepted_at FROM referrals WHERE friend=? AND reward_offer IS NULL",
      row.customer,
    )
    .toArray()[0];
  if (!invitation || row.created_at < invitation.accepted_at) return;
  const unresolved =
    snapshot.fulfillment.mode === "delivery" &&
    snapshot.fulfillment.payee === "shop" &&
    snapshot.fulfillment.tariff === "after_order" &&
    !finance.deliveryAssigned;
  const revenue = orderRevenue(snapshot, finance.salesRefund);
  if (
    unresolved ||
    subtractMinor(finance.paidMinor, finance.returnedMinor) < revenue.revenueMinor ||
    subtractMinor(revenue.revenueMinor, revenue.deliveryMinor) <= 0
  )
    return;
  const offer = issueReferralOffer(storage, invitation.id, "reward", invitation.inviter, invitation.reward_minor, now);
  storage.sql.exec(
    "UPDATE referrals SET reward_offer=?,reward_order=?,rewarded_at=? WHERE id=? AND reward_offer IS NULL",
    offer,
    row.number,
    now,
    invitation.id,
  );
  return true;
}
