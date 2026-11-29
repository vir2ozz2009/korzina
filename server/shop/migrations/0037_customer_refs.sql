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
