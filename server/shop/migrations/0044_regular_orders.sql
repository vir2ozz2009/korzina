CREATE TABLE regular_subscriptions (
  customer TEXT PRIMARY KEY NOT NULL, enabled INTEGER NOT NULL DEFAULT 0,
  period INTEGER NOT NULL DEFAULT 7, version INTEGER NOT NULL DEFAULT 0,
  last_order INTEGER NOT NULL, last_created INTEGER NOT NULL, due_at INTEGER,
  processed INTEGER NOT NULL DEFAULT 0, issued INTEGER NOT NULL DEFAULT 0,
  offer_id TEXT, token TEXT NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE INDEX regular_due ON regular_subscriptions(enabled,due_at);
--> statement-breakpoint
ALTER TABLE carts ADD COLUMN regular_selection TEXT;
--> statement-breakpoint
ALTER TABLE seller_order_index ADD COLUMN regular INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX seller_orders_regular_stage_time ON seller_order_index(regular,stage,receiving_at,number);
--> statement-breakpoint
CREATE TRIGGER regular_order_mark AFTER INSERT ON seller_order_index BEGIN
  UPDATE seller_order_index SET regular=COALESCE((SELECT json_extract(snapshot,'$.regular') FROM orders WHERE number=NEW.number),0) WHERE number=NEW.number;
END;

--> statement-breakpoint
ALTER TABLE orders ADD COLUMN placed_snapshot TEXT;
