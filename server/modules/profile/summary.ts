import { buyerWaitingSql } from "../order-chat/read-state";
import { personalOfferWhere } from "../personal-offers/buyer";

export function profileSummary(storage: DurableObjectStorage, subject: string, telegram: boolean, promotions: boolean) {
  const now = Date.now();
  const orders = storage.sql
    .exec<{ waiting: number; unread: number }>(
      `SELECT COALESCE(MAX(${buyerWaitingSql}),0) AS waiting,
       COALESCE(SUM(c.buyer_unread),0)+(SELECT coalesce(sum(buyer_unread),0) FROM applications WHERE customer=?) AS unread
     FROM orders o LEFT JOIN order_chat c ON c.order_number=o.number WHERE o.customer=?`,
      now,
      subject,
      subject,
    )
    .one();
  const offers =
    telegram && promotions
      ? storage.sql
          .exec<{ count: number }>(
            `SELECT COUNT(*) AS count FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id WHERE ${personalOfferWhere}`,
            subject,
            now,
            now,
          )
          .one().count
      : 0;
  return { waiting: !!orders.waiting, unread: telegram ? orders.unread : 0, offers };
}
