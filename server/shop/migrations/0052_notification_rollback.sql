-- Distinguish an explicit current-dispatcher claim from the immutable old Worker's claim.
ALTER TABLE workday_notice_delivery ADD COLUMN modern_claim INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE workday_notice ADD COLUMN legacy_event TEXT;
--> statement-breakpoint
CREATE INDEX workday_notice_legacy ON workday_notice(legacy_event) WHERE legacy_event IS NOT NULL;
--> statement-breakpoint
ALTER TABLE order_notification_outbox ADD COLUMN runtime INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE order_notification_outbox ADD COLUMN legacy_event TEXT;
--> statement-breakpoint
CREATE INDEX notification_outbox_runtime ON order_notification_outbox(runtime);
--> statement-breakpoint
CREATE INDEX notification_outbox_legacy ON order_notification_outbox(legacy_event,recipient);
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
 UPDATE order_notification_outbox SET runtime=17 WHERE event_key=NEW.event_key AND
 EXISTS(SELECT 1 FROM workday_notice_delivery WHERE event=legacy_event AND recipient=NEW.recipient
 AND outcome IS NOT NULL AND outcome<>'legacy');
 DELETE FROM order_notification_outbox WHERE event_key=NEW.event_key AND runtime=17;
END;
--> statement-breakpoint
-- The old Worker deletes before sendMessage. Preserve that unknown outcome across a code switch.
CREATE TRIGGER notification_legacy_claim AFTER DELETE ON order_notification_outbox
WHEN OLD.runtime=0 BEGIN
 UPDATE workday_notice SET expanded=1 WHERE id=OLD.legacy_event;
 UPDATE workday_notice_delivery SET outcome='unknown',operation='legacy',modern_claim=modern_claim+1
 WHERE event=OLD.legacy_event AND recipient=OLD.recipient AND (outcome IS NULL OR outcome='legacy');
END;
--> statement-breakpoint
CREATE VIEW notification_legacy_projection AS SELECT e.id,e.order_number,e.recipient,e.expires_at,e.created_at,
 e.product_id,e.variant_id,e.variant,e.remaining,e.amount,e.currency,e.revision,
 COALESCE(e.product,(SELECT name FROM products WHERE id=e.product_id)) AS product,
 CASE
 WHEN e.kind='new' AND e.recipient IS NULL THEN 'new'
 WHEN COALESCE(e.demand,e.kind) IN ('debt','refund','paid','composition','time','regular') THEN COALESCE(e.demand,e.kind)
 WHEN e.kind='stock' THEN 'stock'
 WHEN e.recipient IS NOT NULL THEN CASE e.kind
  WHEN 'order.accept' THEN 'accepted' WHEN 'order.markReady' THEN 'ready' WHEN 'order.handOver' THEN 'handed'
  WHEN 'order.markPickedUp' THEN 'completed' WHEN 'order.complete' THEN 'completed'
  WHEN 'order.cancel' THEN 'cancelled' WHEN 'order.cancelled' THEN 'cancelled' END
 WHEN e.kind IN ('order.cancel','order.cancelled') THEN 'cancellation'
 END AS kind
 FROM workday_notice e WHERE e.legacy_event IS NULL;
--> statement-breakpoint
-- An old claim cannot send an unfamiliar kind through its cancellation fallback.
-- RAISE(IGNORE) leaves the projection writes committed but gives the old claim rowsWritten=0.
CREATE TRIGGER notification_old_dispatch BEFORE UPDATE OF outcome ON workday_notice_delivery
WHEN NEW.outcome='unknown' AND OLD.outcome IS NULL AND NEW.modern_claim=OLD.modern_claim
 AND EXISTS(SELECT 1 FROM workday_notice e WHERE e.id=NEW.event AND e.legacy_event IS NULL AND
 (e.kind NOT IN ('receipt','composition','cancellation','stock','chat','accepted','ready','handed','completed','cancelled')
 OR (e.kind='stock' AND e.product_id IS NOT NULL) OR (e.kind='composition' AND e.recipient IS NOT NULL))) BEGIN
 UPDATE workday_notice_delivery SET outcome='legacy',reason='Передано предыдущей версии'
 WHERE event=NEW.event AND recipient=NEW.recipient;
 INSERT OR IGNORE INTO workday_notice(id,kind,order_number,recipient,product,variant,remaining,expires_at,expanded,legacy_event)
 SELECT 'legacy:'||id||':'||NEW.recipient,kind,order_number,recipient,product,variant,remaining,expires_at,1,id
 FROM notification_legacy_projection p WHERE id=NEW.event AND kind IN ('stock','accepted','ready','handed','completed','cancelled','cancellation')
 AND NOT EXISTS(SELECT 1 FROM order_notification_outbox WHERE legacy_event=p.id AND recipient=NEW.recipient);
 INSERT OR IGNORE INTO workday_notice_delivery(event,recipient,due_at,attempts)
 SELECT id,NEW.recipient,OLD.due_at,OLD.attempts FROM workday_notice WHERE legacy_event=NEW.event
 AND id='legacy:'||NEW.event||':'||NEW.recipient;
 INSERT OR IGNORE INTO order_notification_outbox(event_key,kind,order_number,recipient,amount,currency,due_at,attempts,legacy_event)
 SELECT id,kind,order_number,NEW.recipient,
 CASE WHEN kind='new' THEN COALESCE((SELECT total_minor FROM seller_order_index WHERE number=p.order_number),amount) ELSE amount END,
 COALESCE(NULLIF(currency,''),(SELECT currency FROM seller_order_index WHERE number=p.order_number)),
 OLD.due_at,OLD.attempts,id FROM notification_legacy_projection p
 WHERE id=NEW.event AND kind IN ('new','debt','refund','paid','composition','time','regular')
 AND NOT EXISTS(SELECT 1 FROM order_notification_outbox WHERE legacy_event=p.id AND recipient=NEW.recipient);
 UPDATE workday_notice_delivery SET outcome='revoked',reason='Событие отсутствует в предыдущей версии'
 WHERE event=NEW.event AND recipient=NEW.recipient AND outcome='legacy'
 AND NOT EXISTS(SELECT 1 FROM notification_legacy_projection WHERE id=NEW.event AND kind IS NOT NULL);
 SELECT RAISE(IGNORE);
END;
--> statement-breakpoint
CREATE TRIGGER notification_legacy_result AFTER UPDATE OF outcome,attempts,due_at ON workday_notice_delivery
WHEN EXISTS(SELECT 1 FROM workday_notice WHERE id=NEW.event AND legacy_event IS NOT NULL) BEGIN
 UPDATE workday_notice_delivery SET outcome=NEW.outcome,attempts=NEW.attempts,due_at=NEW.due_at,
 modern_claim=modern_claim+1,operation='legacy',reason=NULL
 WHERE event=(SELECT legacy_event FROM workday_notice WHERE id=NEW.event) AND recipient=NEW.recipient;
END;
--> statement-breakpoint
-- Keep the previous version's >5 to zero crossing, without parsing stock JSON on checkout.
DROP TRIGGER workday_notice_stock;
--> statement-breakpoint
CREATE TRIGGER workday_notice_stock AFTER UPDATE OF stock ON variants
WHEN OLD.stock>5 AND NEW.stock BETWEEN 0 AND 5 AND NEW.visible=1 AND NEW.product_available=1 BEGIN
 INSERT INTO workday_notice(id,kind,product,variant,remaining,expires_at,created_at,product_id,variant_id,revision)
 VALUES(CASE WHEN NEW.stock=0 THEN 'stock-zero:'||NEW.id||':'||NEW.stock_revision ELSE 'stock:'||lower(hex(randomblob(16))) END,
 'stock',NULL,NEW.name,NEW.stock,unixepoch('subsec')*1000+86400000,unixepoch('subsec')*1000,NEW.product_id,NEW.id,NEW.stock_revision)
 ON CONFLICT(id) DO NOTHING;
END;
