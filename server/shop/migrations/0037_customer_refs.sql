ALTER TABLE buyer_order_revisions ADD COLUMN customer_ref TEXT;
--> statement-breakpoint
UPDATE buyer_order_revisions SET customer_ref=lower(hex(randomblob(16))) WHERE customer_ref IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX buyer_order_customer_ref ON buyer_order_revisions(customer_ref);
--> statement-breakpoint
CREATE VIEW customer_refs AS SELECT customer_ref AS id,customer AS subject FROM buyer_order_revisions WHERE customer_ref IS NOT NULL;
--> statement-breakpoint
DROP TRIGGER buyer_order_created;
--> statement-breakpoint
CREATE TRIGGER buyer_order_created AFTER INSERT ON orders BEGIN
  INSERT INTO buyer_order_revisions(customer,revision,customer_ref) VALUES(NEW.customer,1,lower(hex(randomblob(16))))
  ON CONFLICT(customer) DO UPDATE SET revision=revision+1;
END;
--> statement-breakpoint
DROP TRIGGER buyer_order_changed;
--> statement-breakpoint
CREATE TRIGGER buyer_order_changed AFTER UPDATE OF status,payment_status,proof_media_id,customer ON orders BEGIN
  INSERT INTO buyer_order_revisions(customer,revision,customer_ref) VALUES(NEW.customer,1,lower(hex(randomblob(16))))
  ON CONFLICT(customer) DO UPDATE SET revision=revision+1;
  INSERT INTO buyer_order_revisions(customer,revision,customer_ref) SELECT OLD.customer,1,lower(hex(randomblob(16))) WHERE OLD.customer != NEW.customer
  ON CONFLICT(customer) DO UPDATE SET revision=revision+1;
  UPDATE settings SET value=CAST(value AS INTEGER)+1 WHERE key='seller_orders_revision' AND OLD.customer != NEW.customer;
END;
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
