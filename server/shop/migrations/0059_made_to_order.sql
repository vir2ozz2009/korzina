ALTER TABLE products ADD waiting_count integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE variants ADD waiting_count integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE products ADD made_to_order integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE variants ADD made_to_order integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE variants ADD guide_minor integer CHECK(guide_minor IS NULL OR guide_minor BETWEEN 1 AND 9007199254740991);
--> statement-breakpoint
CREATE TABLE applications (
 id text PRIMARY KEY, customer text NOT NULL, product_id text NOT NULL, name text NOT NULL, image text,
 customer_name text, initial_text text NOT NULL, currency text NOT NULL, open integer NOT NULL DEFAULT 1,
 revision integer NOT NULL DEFAULT 0, last_at integer NOT NULL, last_side text NOT NULL DEFAULT 'buyer',
 preview text NOT NULL DEFAULT '', buyer_seen integer NOT NULL DEFAULT 0, seller_seen integer NOT NULL DEFAULT 0,
 buyer_unread integer NOT NULL DEFAULT 0, seller_unread integer NOT NULL DEFAULT 0,
 offer_id text, current_order integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX applications_open ON applications(customer,product_id) WHERE open=1;
--> statement-breakpoint
CREATE INDEX applications_customer_page ON applications(customer,last_at DESC,id DESC);
--> statement-breakpoint
CREATE INDEX applications_seller_page ON applications(last_at DESC,id DESC);
--> statement-breakpoint
CREATE TABLE application_offers (
 id text PRIMARY KEY, application_id text NOT NULL REFERENCES applications(id), amount_minor integer NOT NULL CHECK(amount_minor BETWEEN 1 AND 1000000000000),
 description text NOT NULL, created_at integer NOT NULL, used_order integer
);
--> statement-breakpoint
CREATE INDEX application_offers_application ON application_offers(application_id);
--> statement-breakpoint
CREATE TABLE application_events (
 id integer PRIMARY KEY AUTOINCREMENT, application_id text NOT NULL REFERENCES applications(id),
 actor text NOT NULL, side text NOT NULL, kind text NOT NULL, details text NOT NULL, created_at integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX application_events_history ON application_events(application_id,id);
--> statement-breakpoint
CREATE INDEX application_events_rate ON application_events(application_id,actor,created_at);
--> statement-breakpoint
CREATE TABLE product_messages_outbox (
 id text NOT NULL, recipient text NOT NULL, kind text NOT NULL, source text NOT NULL, details text NOT NULL,
 due_at integer NOT NULL, attempts integer NOT NULL DEFAULT 0, outcome text, created_at integer NOT NULL,
 PRIMARY KEY(id,recipient)
);
--> statement-breakpoint
CREATE INDEX product_messages_due ON product_messages_outbox(due_at) WHERE outcome IS NULL;
--> statement-breakpoint
CREATE TABLE restock_waves (variant_id text PRIMARY KEY, wave integer NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE restock_asks (
 variant_id text NOT NULL, customer text NOT NULL, wave integer NOT NULL, revision integer NOT NULL DEFAULT 0,
 selected integer NOT NULL DEFAULT 0, PRIMARY KEY(variant_id,customer)
);
--> statement-breakpoint
CREATE INDEX restock_asks_customer ON restock_asks(customer,variant_id);
--> statement-breakpoint
CREATE TRIGGER restock_available AFTER UPDATE OF stock,visible,sale_pause,product_available,product_paused ON variants
WHEN NEW.made_to_order=0 AND NEW.visible=1 AND NEW.product_available=1 AND NEW.product_paused=0
 AND NEW.sale_pause IS NULL AND (NEW.stock IS NULL OR NEW.stock>0)
 AND EXISTS(SELECT 1 FROM restock_asks WHERE variant_id=NEW.id AND selected=1)
BEGIN
 INSERT OR IGNORE INTO product_messages_outbox(id,recipient,kind,source,details,due_at,created_at)
 SELECT 'restock:'||a.variant_id||':'||a.wave,a.customer,'restock',NEW.id,
 json_object('productId',NEW.product_id,'name',(SELECT name FROM products WHERE id=NEW.product_id),'unit',NEW.name),
 unixepoch()*1000,unixepoch()*1000 FROM restock_asks a WHERE a.variant_id=NEW.id AND a.selected=1 AND a.customer LIKE 'telegram:%';
 DELETE FROM restock_asks WHERE variant_id=NEW.id;
 INSERT INTO restock_waves VALUES(NEW.id,1) ON CONFLICT(variant_id) DO UPDATE SET wave=wave+1;
 UPDATE catalog_state SET seller_stock_version=seller_stock_version+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER restock_delete BEFORE DELETE ON variants BEGIN
 DELETE FROM restock_asks WHERE variant_id=OLD.id;
 DELETE FROM restock_waves WHERE variant_id=OLD.id;
END;
--> statement-breakpoint
CREATE TRIGGER made_mode AFTER UPDATE OF made_to_order ON products WHEN NEW.made_to_order IS NOT OLD.made_to_order BEGIN
 UPDATE variants SET made_to_order=NEW.made_to_order WHERE product_id=NEW.id;
 DELETE FROM restock_asks WHERE variant_id IN (SELECT id FROM variants WHERE product_id=NEW.id) AND NEW.made_to_order=1;
 UPDATE products SET available_price=CASE WHEN sale_pause IS NULL THEN
  CASE WHEN NEW.made_to_order=1 THEN (SELECT coalesce(min(guide_minor),0) FROM variants WHERE product_id=NEW.id AND visible=1)
   ELSE (SELECT min(price_minor) FROM variants WHERE product_id=NEW.id AND visible=1 AND sale_pause IS NULL AND (stock IS NULL OR stock>0)) END END WHERE id=NEW.id;
 UPDATE catalog_state SET version=version+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER made_variant_insert AFTER INSERT ON variants BEGIN
 UPDATE variants SET made_to_order=(SELECT made_to_order FROM products WHERE id=NEW.product_id) WHERE id=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER made_available_price AFTER UPDATE OF available_price,sale_pause ON products
WHEN NEW.made_to_order=1 AND NEW.sale_pause IS NULL AND NEW.available_price IS NOT
 (SELECT coalesce(min(guide_minor),0) FROM variants WHERE product_id=NEW.id AND visible=1)
BEGIN
 UPDATE products SET available_price=(SELECT coalesce(min(guide_minor),0) FROM variants WHERE product_id=NEW.id AND visible=1) WHERE id=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER made_guide_price AFTER UPDATE OF guide_minor ON variants
WHEN NEW.guide_minor IS NOT OLD.guide_minor BEGIN
 UPDATE products SET available_price=(SELECT coalesce(min(guide_minor),0) FROM variants WHERE product_id=NEW.product_id AND visible=1)
 WHERE id=NEW.product_id AND made_to_order=1 AND sale_pause IS NULL;
 UPDATE catalog_state SET version=version+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER restock_count_insert AFTER INSERT ON restock_asks BEGIN
 UPDATE catalog_state SET seller_stock_version=seller_stock_version+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER restock_count_update AFTER UPDATE ON restock_asks BEGIN
 UPDATE catalog_state SET seller_stock_version=seller_stock_version+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER restock_count_delete AFTER DELETE ON restock_asks BEGIN
 UPDATE catalog_state SET seller_stock_version=seller_stock_version+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER restock_expired_guest AFTER DELETE ON sessions
WHEN OLD.kind='guest' AND EXISTS(SELECT 1 FROM restock_asks WHERE customer=OLD.subject) AND NOT EXISTS(SELECT 1 FROM sessions WHERE subject=OLD.subject AND expires_at>unixepoch()*1000)
BEGIN
 DELETE FROM restock_asks WHERE customer=OLD.subject;
END;
--> statement-breakpoint
CREATE TRIGGER application_order_cancel AFTER UPDATE OF status ON orders
WHEN NEW.status='cancelled' AND OLD.status<>'cancelled'
BEGIN
 INSERT INTO application_events(application_id,actor,side,kind,details,created_at)
 SELECT a.id,'order','system','cancelled',json_object('order',NEW.number,'nextApplication',
  (SELECT id FROM applications newer WHERE newer.customer=a.customer AND newer.product_id=a.product_id AND newer.open=1)),unixepoch()*1000
 FROM applications a WHERE a.current_order=NEW.number;
 UPDATE applications SET open=NOT EXISTS(SELECT 1 FROM applications newer WHERE newer.customer=applications.customer AND newer.product_id=applications.product_id AND newer.open=1),
  offer_id=NULL,preview='Заказ отменён',revision=revision+1,last_at=unixepoch()*1000,last_side='system',buyer_unread=buyer_unread+1,seller_unread=seller_unread+1
 WHERE current_order=NEW.number;
END;

--> statement-breakpoint
CREATE TRIGGER restock_total_insert AFTER INSERT ON restock_asks WHEN NEW.selected=1 BEGIN
 UPDATE variants SET waiting_count=waiting_count+1 WHERE id=NEW.variant_id;
 UPDATE products SET waiting_count=waiting_count+1 WHERE id=(SELECT product_id FROM variants WHERE id=NEW.variant_id)
 AND NOT EXISTS(SELECT 1 FROM restock_asks a JOIN variants v ON v.id=a.variant_id WHERE a.customer=NEW.customer AND a.selected=1 AND v.product_id=products.id AND a.variant_id<>NEW.variant_id);
END;
--> statement-breakpoint
CREATE TRIGGER restock_total_delete AFTER DELETE ON restock_asks WHEN OLD.selected=1 BEGIN
 UPDATE variants SET waiting_count=max(0,waiting_count-1) WHERE id=OLD.variant_id;
 UPDATE products SET waiting_count=max(0,waiting_count-1) WHERE id=(SELECT product_id FROM variants WHERE id=OLD.variant_id)
 AND NOT EXISTS(SELECT 1 FROM restock_asks a JOIN variants v ON v.id=a.variant_id WHERE a.customer=OLD.customer AND a.selected=1 AND v.product_id=products.id);
END;
--> statement-breakpoint
CREATE TRIGGER restock_total_update AFTER UPDATE OF selected ON restock_asks WHEN OLD.selected<>NEW.selected BEGIN
 UPDATE variants SET waiting_count=max(0,waiting_count+CASE WHEN NEW.selected=1 THEN 1 ELSE -1 END) WHERE id=NEW.variant_id;
 UPDATE products SET waiting_count=max(0,waiting_count+CASE WHEN NEW.selected=1 THEN 1 ELSE -1 END)
 WHERE id=(SELECT product_id FROM variants WHERE id=NEW.variant_id)
 AND NOT EXISTS(SELECT 1 FROM restock_asks a JOIN variants v ON v.id=a.variant_id WHERE a.customer=NEW.customer AND a.selected=1 AND v.product_id=products.id AND a.variant_id<>NEW.variant_id);
END;

--> statement-breakpoint
CREATE TRIGGER application_chat_badge_insert AFTER INSERT ON applications WHEN NEW.seller_unread>0 BEGIN
 UPDATE settings SET value=CAST(value AS INTEGER)+1 WHERE key='seller_chat_unread';
END;
--> statement-breakpoint
CREATE TRIGGER application_chat_badge_update AFTER UPDATE OF seller_unread ON applications
WHEN (OLD.seller_unread>0)<>(NEW.seller_unread>0) BEGIN
 UPDATE settings SET value=CAST(value AS INTEGER)+CASE WHEN NEW.seller_unread>0 THEN 1 ELSE -1 END WHERE key='seller_chat_unread';
END;

--> statement-breakpoint
CREATE TRIGGER application_cart_insert AFTER INSERT ON carts WHEN instr(NEW.lines,'"offer:')>0 BEGIN
 INSERT INTO settings(key,value) SELECT 'application-cart:'||NEW.customer,'1' WHERE NOT EXISTS(SELECT 1 FROM settings WHERE key='application-cart:'||NEW.customer);
END;
--> statement-breakpoint
CREATE TRIGGER application_cart_update AFTER UPDATE OF lines ON carts WHEN NEW.lines IS NOT OLD.lines AND (instr(NEW.lines,'"offer:')>0 OR instr(OLD.lines,'"offer:')>0) BEGIN
 INSERT INTO settings(key,value) SELECT 'application-cart:'||NEW.customer,'1' WHERE instr(NEW.lines,'"offer:')>0 AND NOT EXISTS(SELECT 1 FROM settings WHERE key='application-cart:'||NEW.customer);
 DELETE FROM settings WHERE key='application-cart:'||NEW.customer AND instr(NEW.lines,'"offer:')=0;
END;
--> statement-breakpoint
CREATE TRIGGER application_cart_delete AFTER DELETE ON carts WHEN instr(OLD.lines,'"offer:')>0 BEGIN
 DELETE FROM settings WHERE key='application-cart:'||OLD.customer;
END;
--> statement-breakpoint
CREATE INDEX workday_stock_variant ON workday_notice(variant_id) WHERE kind='stock';
--> statement-breakpoint
CREATE TRIGGER restock_workday_revision AFTER UPDATE OF waiting_count ON variants WHEN NEW.waiting_count<>OLD.waiting_count BEGIN
 UPDATE settings SET value=CAST(value AS INTEGER)+1 WHERE key='seller_orders_revision';
END;
--> statement-breakpoint
CREATE TRIGGER stock_note_insert_revision AFTER INSERT ON workday_notice WHEN NEW.kind='stock' BEGIN
 UPDATE settings SET value=CAST(value AS INTEGER)+1 WHERE key='seller_orders_revision';
END;
--> statement-breakpoint
CREATE TRIGGER stock_note_delete_revision AFTER DELETE ON workday_notice WHEN OLD.kind='stock' BEGIN
 UPDATE settings SET value=CAST(value AS INTEGER)+1 WHERE key='seller_orders_revision';
END;
--> statement-breakpoint
CREATE TRIGGER stock_note_available_revision AFTER UPDATE OF stock,visible,product_available,product_paused,made_to_order ON variants
WHEN EXISTS(SELECT 1 FROM workday_notice WHERE kind='stock' AND variant_id=NEW.id) BEGIN
 UPDATE settings SET value=CAST(value AS INTEGER)+1 WHERE key='seller_orders_revision';
END;

--> statement-breakpoint
CREATE INDEX product_messages_retention ON product_messages_outbox(created_at) WHERE outcome IS NOT NULL;

--> statement-breakpoint
CREATE INDEX applications_seller_order ON applications(open DESC,(last_side='buyer') DESC,last_at DESC,('a:'||id) DESC);
--> statement-breakpoint
CREATE INDEX applications_buyer_order ON applications(customer,open DESC,(last_side='seller') DESC,last_at DESC,('a:'||id) DESC);
