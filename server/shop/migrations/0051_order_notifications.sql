ALTER TABLE workday_notice ADD COLUMN source_event INTEGER;
--> statement-breakpoint
ALTER TABLE workday_notice ADD COLUMN browser_done INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE workday_notice ADD COLUMN demand TEXT;
--> statement-breakpoint
ALTER TABLE workday_notice ADD COLUMN actor TEXT;
--> statement-breakpoint
ALTER TABLE workday_notice ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE workday_notice ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE workday_notice ADD COLUMN due_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE workday_notice ADD COLUMN product_id TEXT;
--> statement-breakpoint
ALTER TABLE workday_notice ADD COLUMN variant_id TEXT;
--> statement-breakpoint
ALTER TABLE workday_notice ADD COLUMN amount INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE workday_notice ADD COLUMN currency TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE workday_notice_delivery ADD COLUMN bot TEXT;
--> statement-breakpoint
ALTER TABLE workday_notice_delivery ADD COLUMN reason TEXT;
--> statement-breakpoint
ALTER TABLE workday_notice_delivery ADD COLUMN operation TEXT;
--> statement-breakpoint
CREATE TABLE notification_cards (
 bot TEXT NOT NULL, order_number INTEGER NOT NULL REFERENCES orders(number) ON DELETE CASCADE,
 recipient TEXT NOT NULL, side TEXT NOT NULL, message_id INTEGER NOT NULL, revision INTEGER NOT NULL,
 collapse_outcome TEXT, PRIMARY KEY(bot,order_number,recipient,side)
);
--> statement-breakpoint
CREATE TABLE notification_actions (
 token TEXT PRIMARY KEY, bot TEXT NOT NULL, recipient TEXT NOT NULL, side TEXT NOT NULL,
 operation TEXT NOT NULL, object_id TEXT NOT NULL, revision INTEGER NOT NULL,
 payload TEXT NOT NULL DEFAULT '{}', result TEXT, expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX notification_actions_expiry ON notification_actions(expires_at);
--> statement-breakpoint
CREATE TABLE promo_preferences (customer TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1, revision INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE notification_channels (bot TEXT NOT NULL, customer TEXT NOT NULL, available INTEGER NOT NULL, PRIMARY KEY(bot,customer));
--> statement-breakpoint
ALTER TABLE personal_offer_links ADD COLUMN notify_telegram INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX workday_notice_source ON workday_notice(source_event) WHERE source_event IS NOT NULL;
--> statement-breakpoint
DROP TRIGGER workday_notice_cancelled;
--> statement-breakpoint
DROP TRIGGER workday_notice_buyer_stage;
--> statement-breakpoint
DROP TRIGGER workday_notice_stock;
--> statement-breakpoint
CREATE TRIGGER workday_notice_stock AFTER UPDATE OF stock ON variants
WHEN OLD.stock>5 AND NEW.stock BETWEEN 1 AND 5 AND NEW.visible=1 AND NEW.product_available=1 BEGIN
 INSERT INTO workday_notice(id,kind,product,variant,remaining,expires_at,created_at,product_id,variant_id,revision)
 VALUES('stock:'||lower(hex(randomblob(16))),'stock',NULL,NEW.name,NEW.stock,
 unixepoch('subsec')*1000+86400000,unixepoch('subsec')*1000,NEW.product_id,NEW.id,NEW.stock_revision);
END;
--> statement-breakpoint
CREATE TRIGGER notification_order_event AFTER INSERT ON buyer_order_events
WHEN NEW.event NOT LIKE 'chat.%' AND NEW.event NOT IN ('order.setAllPacked','order.setLinePacked') BEGIN
 INSERT OR IGNORE INTO workday_notice(id,kind,order_number,recipient,source_event,actor,revision,created_at,expires_at)
 SELECT 'event:'||NEW.id||':buyer',NEW.event,NEW.order_number,substr(o.customer,10),NEW.id,NEW.actor,o.version,NEW.created_at,NEW.created_at+86400000
 FROM orders o WHERE o.number=NEW.order_number AND json_extract(o.snapshot,'$.telegramLinked')=1
 AND o.customer GLOB 'telegram:[0-9]*' AND substr(o.customer,10) NOT GLOB '*[^0-9]*';
 INSERT OR IGNORE INTO workday_notice(id,kind,order_number,source_event,actor,revision,created_at,expires_at)
 SELECT 'event:'||NEW.id||':seller',NEW.event,NEW.order_number,NEW.id,NEW.actor,o.version,NEW.created_at,NEW.created_at+86400000
 FROM orders o WHERE o.number=NEW.order_number;
END;
--> statement-breakpoint
INSERT OR IGNORE INTO workday_notice(id,kind,order_number,recipient,amount,currency,due_at,created_at,expires_at,expanded)
 SELECT event_key,kind,order_number,CASE WHEN kind='new' THEN NULL ELSE recipient END,amount,currency,due_at,due_at,due_at+86400000,1
 FROM order_notification_outbox;
--> statement-breakpoint
INSERT OR IGNORE INTO workday_notice_delivery(event,recipient,due_at,attempts)
 SELECT event_key,recipient,due_at,attempts FROM order_notification_outbox;
--> statement-breakpoint
DELETE FROM order_notification_outbox;
--> statement-breakpoint
CREATE TRIGGER notification_legacy_outbox AFTER INSERT ON order_notification_outbox BEGIN
 UPDATE workday_notice SET demand=NEW.kind,amount=NEW.amount,currency=NEW.currency
 WHERE id='event:'||CAST(substr(NEW.event_key,instr(NEW.event_key,':')+1) AS INTEGER)||':buyer' AND NEW.event_key LIKE 'payment:%';
 INSERT OR IGNORE INTO workday_notice(id,kind,order_number,recipient,amount,currency,due_at,created_at,expires_at,expanded)
 SELECT NEW.event_key,NEW.kind,NEW.order_number,CASE WHEN NEW.kind='new' THEN NULL ELSE NEW.recipient END,
 NEW.amount,NEW.currency,NEW.due_at,NEW.due_at,NEW.due_at+86400000,1
 WHERE NOT EXISTS(SELECT 1 FROM workday_notice WHERE NEW.kind<>'regular' AND (NEW.event_key LIKE 'payment:%' OR NEW.event_key LIKE 'change:%') AND source_event=CAST(substr(NEW.event_key,instr(NEW.event_key,':')+1) AS INTEGER))
 AND NEW.event_key NOT LIKE 'buyer-cancel:%';
 INSERT OR IGNORE INTO workday_notice_delivery(event,recipient,due_at,attempts)
 SELECT NEW.event_key,NEW.recipient,NEW.due_at,NEW.attempts WHERE EXISTS(SELECT 1 FROM workday_notice WHERE id=NEW.event_key);
 DELETE FROM order_notification_outbox WHERE event_key=NEW.event_key;
END;
--> statement-breakpoint
ALTER TABLE customer_telegram_exchanges ADD COLUMN watch_order INTEGER;
--> statement-breakpoint
UPDATE workday_notice SET created_at=expires_at-86400000 WHERE created_at=0;
--> statement-breakpoint
ALTER TABLE personal_offer_links ADD COLUMN notification_reason TEXT;
--> statement-breakpoint
DROP TRIGGER workday_notice_replacement_receipt;
--> statement-breakpoint
CREATE TRIGGER workday_notice_replacement_receipt AFTER UPDATE OF proof_media_id ON orders
WHEN NEW.payment_status='pending_review' AND NEW.proof_media_id IS NOT NULL AND NEW.proof_media_id IS NOT OLD.proof_media_id BEGIN
 INSERT OR IGNORE INTO workday_notice(id,kind,order_number,expires_at,created_at,revision)
 VALUES('receipt:'||NEW.number||':'||NEW.proof_media_id,'receipt',NEW.number,unixepoch('subsec')*1000+86400000,unixepoch('subsec')*1000,NEW.version);
END;
--> statement-breakpoint
CREATE TRIGGER notification_topup_receipt AFTER UPDATE OF fulfillment_state ON orders
WHEN json_extract(NEW.fulfillment_state,'$.topUp.proof') IS NOT json_extract(OLD.fulfillment_state,'$.topUp.proof') AND json_extract(NEW.fulfillment_state,'$.topUp.status')='pending_review' BEGIN
 INSERT OR IGNORE INTO workday_notice(id,kind,order_number,expires_at,created_at,revision)
 VALUES('receipt:'||NEW.number||':'||json_extract(NEW.fulfillment_state,'$.topUp.proof'),'receipt',NEW.number,unixepoch('subsec')*1000+86400000,unixepoch('subsec')*1000,NEW.version);
END;
--> statement-breakpoint
ALTER TABLE products ADD COLUMN stock_notices TEXT;
--> statement-breakpoint
CREATE INDEX products_stock_notices ON products(id) WHERE stock_notices IS NOT NULL;
--> statement-breakpoint
DROP TRIGGER variants_catalog_stock_availability;
--> statement-breakpoint
CREATE TRIGGER variants_catalog_stock_availability AFTER UPDATE OF stock ON variants
WHEN (OLD.stock IS NULL OR OLD.stock>0) != (NEW.stock IS NULL OR NEW.stock>0)
 AND OLD.product_id IS NEW.product_id AND OLD.visible IS NEW.visible AND OLD.price_minor IS NEW.price_minor AND OLD.sale_pause IS NEW.sale_pause
BEGIN
 UPDATE products SET available_price=CASE WHEN sale_pause IS NULL THEN (SELECT min(price_minor) FROM variants
 WHERE product_id=products.id AND visible=1 AND sale_pause IS NULL AND (stock IS NULL OR stock>0)) END,
 stock_notices=CASE WHEN OLD.stock>0 AND NEW.stock=0 AND NEW.visible=1 AND NEW.product_available=1 THEN
 json_patch(COALESCE(stock_notices,'{}'),json_object(NEW.id,json_object('id','stock:'||lower(hex(randomblob(16))),'at',unixepoch('subsec')*1000,'variant',NEW.name,'revision',NEW.stock_revision))) ELSE stock_notices END
 WHERE id=NEW.product_id;
END;
--> statement-breakpoint
DROP TRIGGER variants_catalog_price_update;
--> statement-breakpoint
CREATE TRIGGER variants_catalog_price_update AFTER UPDATE OF product_id,visible,price_minor,sale_pause ON variants
WHEN OLD.product_id IS NOT NEW.product_id OR OLD.visible IS NOT NEW.visible OR OLD.price_minor IS NOT NEW.price_minor OR OLD.sale_pause IS NOT NEW.sale_pause
BEGIN
 UPDATE products SET available_price=CASE WHEN sale_pause IS NULL THEN (SELECT min(price_minor) FROM variants
 WHERE product_id=products.id AND visible=1 AND sale_pause IS NULL AND (stock IS NULL OR stock>0)) END,
 has_catalog_offer=EXISTS(SELECT 1 FROM variants WHERE product_id=products.id AND visible=1),
 stock_notices=CASE WHEN id=NEW.product_id AND OLD.stock>0 AND NEW.stock=0 AND NEW.visible=1 AND NEW.product_available=1 THEN
 json_patch(COALESCE(stock_notices,'{}'),json_object(NEW.id,json_object('id','stock:'||lower(hex(randomblob(16))),'at',unixepoch('subsec')*1000,'variant',NEW.name,'revision',NEW.stock_revision))) ELSE stock_notices END
 WHERE id IN (OLD.product_id,NEW.product_id);
END;
