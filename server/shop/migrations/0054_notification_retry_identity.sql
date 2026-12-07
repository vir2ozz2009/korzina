-- The immutable old sender retries only its original columns, omitting legacy_event.
-- Resolve the encoded projection key back to the same logical delivery before any explicit retry.
DROP TRIGGER notification_legacy_outbox;
--> statement-breakpoint
CREATE TRIGGER notification_legacy_outbox AFTER INSERT ON order_notification_outbox BEGIN
 UPDATE order_notification_outbox SET legacy_event=COALESCE(NEW.legacy_event,
  (SELECT id FROM workday_notice WHERE id=NEW.event_key),
  (SELECT id FROM workday_notice WHERE id=substr(NEW.event_key,1,length(NEW.event_key)-length(NEW.recipient)-8)
   AND id||':legacy:'||NEW.recipient=NEW.event_key),
  (SELECT id FROM workday_notice WHERE source_event=CAST(substr(NEW.event_key,instr(NEW.event_key,':')+1) AS INTEGER)
   AND recipient=NEW.recipient AND NEW.kind<>'regular' AND (NEW.event_key LIKE 'payment:%' OR NEW.event_key LIKE 'change:%') LIMIT 1),NEW.event_key)
 WHERE event_key=NEW.event_key;
 UPDATE workday_notice SET demand=NEW.kind,amount=NEW.amount,currency=NEW.currency
 WHERE id=(SELECT legacy_event FROM order_notification_outbox WHERE event_key=NEW.event_key) AND NEW.event_key LIKE 'payment:%';
 INSERT OR IGNORE INTO workday_notice(id,kind,order_number,recipient,amount,currency,due_at,created_at,expires_at,expanded)
 SELECT legacy_event,NEW.kind,NEW.order_number,CASE WHEN NEW.kind='new' THEN NULL ELSE NEW.recipient END,
 NEW.amount,NEW.currency,NEW.due_at,NEW.due_at,NEW.due_at+86400000,1 FROM order_notification_outbox
 WHERE event_key=NEW.event_key AND NEW.event_key NOT LIKE 'buyer-cancel:%';
 INSERT OR IGNORE INTO workday_notice_delivery(event,recipient,due_at,attempts)
 SELECT q.legacy_event,NEW.recipient,NEW.due_at,NEW.attempts FROM order_notification_outbox q
 WHERE q.event_key=NEW.event_key AND EXISTS(SELECT 1 FROM workday_notice e WHERE e.id=q.legacy_event);
 -- Only an explicit retry after a known failure may re-arm an old dispatcher's claim.
 UPDATE workday_notice_delivery SET outcome=NULL,attempts=NEW.attempts,due_at=NEW.due_at
 WHERE event=(SELECT legacy_event FROM order_notification_outbox WHERE event_key=NEW.event_key)
 AND recipient=NEW.recipient AND outcome='unknown' AND NEW.attempts>attempts;
 UPDATE order_notification_outbox SET runtime=2 WHERE event_key=NEW.event_key AND EXISTS(
 SELECT 1 FROM order_notification_outbox other WHERE other.legacy_event=order_notification_outbox.legacy_event
 AND other.recipient=NEW.recipient AND other.event_key<>NEW.event_key);
 UPDATE order_notification_outbox SET runtime=2 WHERE event_key=NEW.event_key AND
 EXISTS(SELECT 1 FROM workday_notice_delivery WHERE event=legacy_event AND recipient=NEW.recipient
 AND outcome IS NOT NULL AND outcome NOT IN ('legacy','queued'));
 DELETE FROM order_notification_outbox WHERE event_key=NEW.event_key AND runtime=2;
END;

