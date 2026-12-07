// Called in the producer/claim transaction, outside SQL triggers: Workers limits nested trigger depth.
// The current sender reads only the canonical delivery; the old sender can read this projection.
export function ensureLegacyNotification(
  storage: DurableObjectStorage,
  event: string,
  recipient: string,
  due: number,
  attempts = 0,
) {
  storage.sql.exec(
    `INSERT OR IGNORE INTO order_notification_outbox(event_key,kind,order_number,recipient,amount,currency,due_at,attempts,legacy_event,runtime)
     SELECT CASE WHEN p.kind='regular' THEN p.id ELSE p.id||':legacy:'||? END,p.kind,p.order_number,?,
     CASE WHEN p.kind='new' THEN COALESCE((SELECT total_minor FROM seller_order_index WHERE number=p.order_number),p.amount) ELSE p.amount END,
     COALESCE(NULLIF(p.currency,''),(SELECT currency FROM seller_order_index WHERE number=p.order_number)),?,?,p.id,1
     FROM notification_legacy_projection p JOIN workday_notice_delivery d ON d.event=p.id AND d.recipient=?
     WHERE p.id=? AND (d.outcome IS NULL OR d.outcome='queued') AND p.kind IN ('new','debt','refund','paid','composition','time','regular')
     AND NOT EXISTS(SELECT 1 FROM order_notification_outbox q WHERE q.legacy_event=p.id AND q.recipient=?)`,
    recipient,
    recipient,
    due,
    attempts,
    recipient,
    event,
    recipient,
  );
}
