ALTER TABLE `products` ADD `storefront_position` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `products_order_idx` ON `products` (`storefront_position`,`id`);--> statement-breakpoint
CREATE INDEX `products_catalog_order_idx` ON `products` (`published`,`visible`,`has_catalog_offer`,`catalog_sold_out`,`storefront_position`,`id`);--> statement-breakpoint
-- One-time backfill. Subsequent starts use the migration journal, never this order again.
WITH initial AS (SELECT id,row_number() OVER (ORDER BY id) AS place FROM products)
UPDATE products SET storefront_position=(SELECT place FROM initial WHERE initial.id=products.id);
--> statement-breakpoint
-- Also covers named INSERTs from an older Worker during a code rollback.
CREATE TRIGGER products_storefront_insert AFTER INSERT ON products
WHEN NEW.storefront_position=0
BEGIN
 UPDATE products SET storefront_position=coalesce((SELECT min(storefront_position)-1 FROM products WHERE id<>NEW.id),-1) WHERE id=NEW.id;
END;
--> statement-breakpoint
UPDATE catalog_state SET version=version+1,selection_version=selection_version+1 WHERE id=1;
