CREATE TABLE personal_offer_links (
  offer_id TEXT PRIMARY KEY NOT NULL REFERENCES promo_offers(id),
  customer TEXT NOT NULL,
  goal TEXT NOT NULL CHECK(goal IN ('next','permanent')),
  issued_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX personal_offer_customer ON personal_offer_links(customer,offer_id);
--> statement-breakpoint
ALTER TABLE carts ADD COLUMN selected_personal_offer TEXT;
--> statement-breakpoint
CREATE TABLE personal_offer_events (
  id TEXT PRIMARY KEY NOT NULL,
  offer_id TEXT NOT NULL REFERENCES personal_offer_links(offer_id),
  event TEXT NOT NULL,
  order_number INTEGER REFERENCES orders(number),
  related_offer_id TEXT REFERENCES promo_offers(id),
  actor TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX personal_offer_events_offer ON personal_offer_events(offer_id,created_at,id);
--> statement-breakpoint
ALTER TABLE promo_uses ADD COLUMN event_id TEXT;
--> statement-breakpoint
CREATE VIEW personal_offer_history AS
SELECT id,offer_id,event,order_number,actor,created_at FROM personal_offer_events
UNION ALL SELECT 'use:'||COALESCE(u.event_id,'unavailable'),u.offer_id,'used',u.order_number,'system',o.created_at
  FROM promo_uses u JOIN personal_offer_links l ON l.offer_id=u.offer_id JOIN orders o ON o.number=u.order_number
UNION ALL SELECT 'restore:'||COALESCE(u.event_id,'unavailable'),u.offer_id,'restored',u.order_number,'system',u.released_at
  FROM promo_uses u JOIN personal_offer_links l ON l.offer_id=u.offer_id WHERE u.released_at IS NOT NULL;
--> statement-breakpoint
CREATE TABLE personal_issue_batches (
  id TEXT PRIMARY KEY NOT NULL,
  actor TEXT NOT NULL,
  terms TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE personal_issue_batch_items (
  batch_id TEXT NOT NULL REFERENCES personal_issue_batches(id),
  recipient_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('pending','issued','failed')),
  offer_id TEXT REFERENCES promo_offers(id),
  error TEXT,
  PRIMARY KEY(batch_id,recipient_id)
);
--> statement-breakpoint
CREATE INDEX personal_batch_pending ON personal_issue_batch_items(batch_id,state,recipient_id);
--> statement-breakpoint
CREATE INDEX personal_batch_offer ON personal_issue_batch_items(offer_id);
--> statement-breakpoint
CREATE TABLE personal_batch_revocations (
  id TEXT PRIMARY KEY NOT NULL,
  batch_id TEXT NOT NULL REFERENCES personal_issue_batches(id),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE personal_batch_revoke_items (
  revocation_id TEXT NOT NULL REFERENCES personal_batch_revocations(id),
  offer_id TEXT NOT NULL REFERENCES promo_offers(id),
  expected_revision INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('pending','revoked','failed')),
  error TEXT,
  PRIMARY KEY(revocation_id,offer_id)
);
--> statement-breakpoint
CREATE INDEX personal_batch_revoke_pending ON personal_batch_revoke_items(revocation_id,state,offer_id);
--> statement-breakpoint
DROP TRIGGER variants_catalog_price_update;
--> statement-breakpoint
CREATE TRIGGER variants_catalog_price_update AFTER UPDATE OF product_id,visible,price_minor,sale_pause ON variants
WHEN OLD.product_id IS NOT NEW.product_id OR OLD.visible IS NOT NEW.visible OR OLD.price_minor IS NOT NEW.price_minor OR OLD.sale_pause IS NOT NEW.sale_pause
BEGIN
  UPDATE products SET available_price=CASE WHEN sale_pause IS NULL THEN (SELECT min(price_minor) FROM variants
    WHERE product_id=products.id AND visible=1 AND sale_pause IS NULL AND (stock IS NULL OR stock>0)) END,
    has_catalog_offer=EXISTS(SELECT 1 FROM variants WHERE product_id=products.id AND visible=1)
    WHERE id IN (OLD.product_id,NEW.product_id);
END;
--> statement-breakpoint
CREATE TRIGGER variants_catalog_stock_availability AFTER UPDATE OF stock ON variants
WHEN (OLD.stock IS NULL OR OLD.stock>0) != (NEW.stock IS NULL OR NEW.stock>0)
 AND OLD.product_id IS NEW.product_id AND OLD.visible IS NEW.visible AND OLD.price_minor IS NEW.price_minor AND OLD.sale_pause IS NEW.sale_pause
BEGIN
  UPDATE products SET available_price=CASE WHEN sale_pause IS NULL THEN (SELECT min(price_minor) FROM variants
    WHERE product_id=products.id AND visible=1 AND sale_pause IS NULL AND (stock IS NULL OR stock>0)) END WHERE id=NEW.product_id;
END;
--> statement-breakpoint
ALTER TABLE carts ADD COLUMN telegram_username TEXT;
