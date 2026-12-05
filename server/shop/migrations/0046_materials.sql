CREATE TABLE materials (
 id TEXT PRIMARY KEY NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('collections','banners')),
 data TEXT NOT NULL,
 photo_id TEXT REFERENCES media(id),
 target_id TEXT,
 target_name TEXT NOT NULL DEFAULT '',
 published INTEGER NOT NULL DEFAULT 0,
 expires_at INTEGER,
 expired INTEGER NOT NULL DEFAULT 0,
 version INTEGER NOT NULL DEFAULT 0,
 position INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX materials_order_idx ON materials(kind,position,id);
--> statement-breakpoint
CREATE INDEX materials_target_idx ON materials(target_id);
--> statement-breakpoint
CREATE INDEX materials_photo_idx ON materials(photo_id);
--> statement-breakpoint
CREATE TABLE collection_products (
 collection_id TEXT NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
 product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 position INTEGER NOT NULL,
 PRIMARY KEY(collection_id,product_id)
);
--> statement-breakpoint
CREATE INDEX collection_products_order_idx ON collection_products(collection_id,position);
--> statement-breakpoint
CREATE TABLE material_orders(kind TEXT PRIMARY KEY NOT NULL, version INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
INSERT INTO material_orders(kind) VALUES ('collections'),('banners');
--> statement-breakpoint
CREATE TRIGGER material_product_removed BEFORE DELETE ON products BEGIN
 UPDATE materials SET version=version+1 WHERE id IN (SELECT collection_id FROM collection_products WHERE product_id=OLD.id);
END;
