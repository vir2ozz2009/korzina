CREATE TABLE notification_waits (
 id TEXT PRIMARY KEY,
 kind TEXT NOT NULL,
 order_number INTEGER NOT NULL REFERENCES orders(number) ON DELETE CASCADE,
 token TEXT,
 created_at INTEGER NOT NULL,
 assigned_at INTEGER NOT NULL,
 day TEXT,
 due_at INTEGER,
 eligible_at INTEGER,
 state TEXT NOT NULL DEFAULT 'waiting'
);
--> statement-breakpoint
CREATE INDEX notification_waits_due ON notification_waits(due_at) WHERE state IN ('waiting','queued');
--> statement-breakpoint
CREATE INDEX notification_waits_order ON notification_waits(order_number);
--> statement-breakpoint
-- Existing order_outbox and receipt notices are the atomic source facts. Enrollment runs
-- with their consumption in the background, without adding writes to checkout.
INSERT INTO settings(key,value) SELECT 'notify_min_order_start',COALESCE(max(number),0) FROM orders;
--> statement-breakpoint
INSERT INTO settings(key,value) SELECT 'notify_min_receipt_cursor',COALESCE(max(rowid),0) FROM workday_notice WHERE kind='receipt';
--> statement-breakpoint
CREATE TRIGGER notify_min_order_changed AFTER UPDATE OF status,payment_status,proof_media_id,fulfillment_state,snapshot ON orders BEGIN
 UPDATE notification_waits SET state='done',due_at=NULL WHERE order_number=NEW.number AND state<>'done' AND (
 NEW.status='cancelled' OR (kind='reminder.accept' AND NEW.status<>'placed') OR
 (kind='reminder.receipt' AND ((id LIKE 'remind:topup:%' AND (json_extract(NEW.fulfillment_state,'$.topUp.status') IS NOT 'pending_review' OR token IS NOT json_extract(NEW.fulfillment_state,'$.topUp.proof'))) OR
 (id LIKE 'remind:proof:%' AND (NEW.payment_status<>'pending_review' OR token IS NOT NEW.proof_media_id)))) OR
 (kind='reminder.morning' AND NEW.status IN ('ready','handed','completed')));
 UPDATE notification_waits SET due_at=0,
 assigned_at=CASE WHEN kind='reminder.morning' AND day IS NOT json_extract(NEW.snapshot,'$.time.date') THEN unixepoch('subsec')*1000 ELSE assigned_at END,
 day=CASE WHEN kind='reminder.morning' THEN json_extract(NEW.snapshot,'$.time.date') ELSE day END
 WHERE order_number=NEW.number AND state IN ('waiting','queued') AND (due_at IS NOT 0 OR (kind='reminder.morning' AND day IS NOT json_extract(NEW.snapshot,'$.time.date')));

END;
--> statement-breakpoint
CREATE TRIGGER notify_min_hours AFTER UPDATE OF value ON settings WHEN NEW.key IN ('receiving_schedule','admin_settings') AND NEW.value IS NOT OLD.value BEGIN
 UPDATE notification_waits SET due_at=0,eligible_at=CASE WHEN state='waiting' AND eligible_at>=0 THEN NULL ELSE eligible_at END WHERE state IN ('waiting','queued');

END;

--> statement-breakpoint
CREATE TRIGGER notify_min_hours_insert AFTER INSERT ON settings WHEN NEW.key IN ('receiving_schedule','admin_settings') BEGIN
 UPDATE notification_waits SET due_at=0,eligible_at=CASE WHEN state='waiting' AND eligible_at>=0 THEN NULL ELSE eligible_at END WHERE state IN ('waiting','queued');
END;

--> statement-breakpoint
CREATE INDEX notification_receipt_cursor ON workday_notice(kind) WHERE kind='receipt';
--> statement-breakpoint
CREATE INDEX notification_waits_retire ON notification_waits(created_at) WHERE state='done' AND created_at>0;
