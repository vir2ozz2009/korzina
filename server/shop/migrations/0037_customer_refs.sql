CREATE TABLE customer_refs (
  id TEXT PRIMARY KEY NOT NULL,
  subject TEXT NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE INDEX orders_customer_created ON orders(customer,created_at,number);
--> statement-breakpoint
INSERT INTO customer_refs(id,subject)
SELECT lower(hex(randomblob(16))),customer FROM orders GROUP BY customer;
--> statement-breakpoint
CREATE TRIGGER customer_ref_order_insert AFTER INSERT ON orders BEGIN
  INSERT OR IGNORE INTO customer_refs(id,subject) VALUES(lower(hex(randomblob(16))),NEW.customer);
END;
--> statement-breakpoint
CREATE TRIGGER customer_ref_order_transfer AFTER UPDATE OF customer ON orders WHEN OLD.customer<>NEW.customer BEGIN
  INSERT OR IGNORE INTO customer_refs(id,subject) VALUES(lower(hex(randomblob(16))),NEW.customer);
  DELETE FROM customer_refs WHERE subject=OLD.customer AND NOT EXISTS(SELECT 1 FROM orders WHERE customer=OLD.customer);
  UPDATE settings SET value=CAST(value AS INTEGER)+1 WHERE key='seller_orders_revision';
END;
