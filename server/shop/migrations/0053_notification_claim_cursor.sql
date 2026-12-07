-- Workers rowsWritten includes trigger writes: an ignored UPDATE cannot safely suppress an old send.
-- Hide unfamiliar pending kinds from the old SELECT instead; keep compatible projections until claim.
DROP TRIGGER notification_old_dispatch;
--> statement-breakpoint
DROP TRIGGER notification_legacy_result;
--> statement-breakpoint
DROP TRIGGER notification_legacy_claim;
--> statement-breakpoint
DROP TRIGGER notification_legacy_outbox;
--> statement-breakpoint
CREATE TRIGGER notification_legacy_outbox AFTER INSERT ON order_notification_outbox BEGIN
 UPDATE order_notification_outbox SET legacy_event=COALESCE(NEW.legacy_event,
  (SELECT id FROM workday_notice WHERE id=NEW.event_key),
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

--> statement-breakpoint
CREATE INDEX notification_pending ON workday_notice_delivery(due_at,event) WHERE outcome IS NULL OR outcome='queued';
--> statement-breakpoint
CREATE TRIGGER notification_compat_insert AFTER INSERT ON workday_notice_delivery
WHEN NEW.outcome IS NULL AND EXISTS(SELECT 1 FROM workday_notice e WHERE e.id=NEW.event AND e.legacy_event IS NULL AND
 (e.kind NOT IN ('receipt','composition','cancellation','stock','chat','accepted','ready','handed','completed','cancelled')
 OR (e.kind='stock' AND e.product_id IS NOT NULL) OR (e.kind='composition' AND e.recipient IS NOT NULL))) BEGIN

 UPDATE workday_notice_delivery SET outcome='queued' WHERE event=NEW.event AND recipient=NEW.recipient;
 INSERT OR IGNORE INTO workday_notice(id,kind,order_number,recipient,product,variant,remaining,expires_at,expanded,legacy_event)
 SELECT 'legacy:'||id||':'||NEW.recipient,kind,order_number,recipient,product,variant,remaining,expires_at,1,id
 FROM notification_legacy_projection p WHERE id=NEW.event AND kind IN ('stock','accepted','ready','handed','completed','cancelled','cancellation');
 INSERT OR IGNORE INTO workday_notice_delivery(event,recipient,due_at,attempts)
 SELECT id,NEW.recipient,NEW.due_at,NEW.attempts FROM workday_notice WHERE legacy_event=NEW.event
 AND id='legacy:'||NEW.event||':'||NEW.recipient;
 UPDATE workday_notice_delivery SET outcome=NULL,due_at=NEW.due_at,attempts=NEW.attempts
 WHERE event='legacy:'||NEW.event||':'||NEW.recipient AND recipient=NEW.recipient AND outcome IS NOT NULL;

END;
--> statement-breakpoint
CREATE TRIGGER notification_compat_retry AFTER UPDATE OF outcome ON workday_notice_delivery
WHEN NEW.outcome IS NULL AND EXISTS(SELECT 1 FROM workday_notice e WHERE e.id=NEW.event AND e.legacy_event IS NULL AND
 (e.kind NOT IN ('receipt','composition','cancellation','stock','chat','accepted','ready','handed','completed','cancelled')
 OR (e.kind='stock' AND e.product_id IS NOT NULL) OR (e.kind='composition' AND e.recipient IS NOT NULL))) BEGIN

 UPDATE workday_notice_delivery SET outcome='queued' WHERE event=NEW.event AND recipient=NEW.recipient;
 INSERT OR IGNORE INTO workday_notice(id,kind,order_number,recipient,product,variant,remaining,expires_at,expanded,legacy_event)
 SELECT 'legacy:'||id||':'||NEW.recipient,kind,order_number,recipient,product,variant,remaining,expires_at,1,id
 FROM notification_legacy_projection p WHERE id=NEW.event AND kind IN ('stock','accepted','ready','handed','completed','cancelled','cancellation');
 INSERT OR IGNORE INTO workday_notice_delivery(event,recipient,due_at,attempts)
 SELECT id,NEW.recipient,NEW.due_at,NEW.attempts FROM workday_notice WHERE legacy_event=NEW.event
 AND id='legacy:'||NEW.event||':'||NEW.recipient;
 UPDATE workday_notice_delivery SET outcome=NULL,due_at=NEW.due_at,attempts=NEW.attempts
 WHERE event='legacy:'||NEW.event||':'||NEW.recipient AND recipient=NEW.recipient AND outcome IS NOT NULL;

END;
--> statement-breakpoint
-- A real old send claims before API; a current transfer never re-arms a terminal outcome.
CREATE TRIGGER notification_legacy_claim AFTER DELETE ON order_notification_outbox
WHEN OLD.runtime<>2 BEGIN
 UPDATE workday_notice SET expanded=1 WHERE id=OLD.legacy_event;
 UPDATE workday_notice_delivery SET outcome='unknown',operation='legacy'
 WHERE event=OLD.legacy_event AND recipient=OLD.recipient AND (outcome IS NULL OR outcome IN ('legacy','queued'));
END;
--> statement-breakpoint
-- Both dispatchers claim/suppress the same logical delivery before making any API call.
CREATE TRIGGER notification_compat_terminal AFTER UPDATE OF outcome ON workday_notice_delivery
WHEN NEW.outcome IS NOT NULL AND NEW.outcome<>'queued' AND NEW.outcome IS NOT OLD.outcome
 AND EXISTS(SELECT 1 FROM workday_notice WHERE id=NEW.event AND legacy_event IS NULL) BEGIN
 UPDATE order_notification_outbox SET runtime=2 WHERE legacy_event=NEW.event AND recipient=NEW.recipient;
 DELETE FROM order_notification_outbox WHERE legacy_event=NEW.event AND recipient=NEW.recipient;
 UPDATE workday_notice_delivery SET outcome=NEW.outcome,reason=NEW.reason,due_at=NEW.due_at,attempts=NEW.attempts
 WHERE recipient=NEW.recipient AND outcome IS NOT NEW.outcome AND event IN (SELECT id FROM workday_notice WHERE legacy_event=NEW.event);
END;
--> statement-breakpoint
CREATE TRIGGER notification_legacy_result AFTER UPDATE OF outcome,attempts,due_at ON workday_notice_delivery
WHEN EXISTS(SELECT 1 FROM workday_notice WHERE id=NEW.event AND legacy_event IS NOT NULL) BEGIN
 UPDATE workday_notice_delivery SET outcome=CASE WHEN NEW.outcome IS NULL AND outcome='queued' THEN 'queued' ELSE NEW.outcome END,attempts=NEW.attempts,due_at=NEW.due_at,operation='legacy',reason=NULL
 WHERE event=(SELECT legacy_event FROM workday_notice WHERE id=NEW.event) AND recipient=NEW.recipient AND ((outcome IS NOT NEW.outcome AND NOT(NEW.outcome IS NULL AND outcome='queued')) OR attempts IS NOT NEW.attempts OR due_at IS NOT NEW.due_at);
END;
--> statement-breakpoint
-- Existing pending records move to the new internal waiting marker; known outcomes stay untouched.
UPDATE workday_notice_delivery SET outcome=NULL WHERE outcome IS NULL OR outcome='legacy';

--> statement-breakpoint
INSERT OR IGNORE INTO order_notification_outbox(event_key,kind,order_number,recipient,amount,currency,due_at,attempts,legacy_event,runtime)
 SELECT CASE WHEN p.kind='regular' THEN p.id ELSE p.id||':legacy:'||d.recipient END,p.kind,p.order_number,d.recipient,
 CASE WHEN p.kind='new' THEN COALESCE((SELECT total_minor FROM seller_order_index WHERE number=p.order_number),p.amount) ELSE p.amount END,
 COALESCE(NULLIF(p.currency,''),(SELECT currency FROM seller_order_index WHERE number=p.order_number)),
 d.due_at,d.attempts,p.id,1 FROM notification_legacy_projection p JOIN workday_notice_delivery d ON d.event=p.id
 WHERE d.outcome='queued' AND p.kind IN ('new','debt','refund','paid','composition','time','regular')
 AND NOT EXISTS(SELECT 1 FROM order_notification_outbox q WHERE q.legacy_event=p.id AND q.recipient=d.recipient);
