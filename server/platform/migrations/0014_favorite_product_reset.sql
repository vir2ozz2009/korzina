ALTER TABLE feature_overrides ADD reset_revision integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE feature_overrides SET reset_revision=1 WHERE key='favoriteProduct' AND enabled=0;
--> statement-breakpoint
CREATE TRIGGER favorite_product_addon_disabled_insert AFTER INSERT ON feature_overrides
WHEN NEW.key='favoriteProduct' AND NEW.enabled=0 AND NEW.reset_revision=0
BEGIN
  UPDATE feature_overrides SET reset_revision=1 WHERE shop_id=NEW.shop_id AND key=NEW.key;
END;
--> statement-breakpoint
CREATE TRIGGER favorite_product_addon_disabled_update AFTER UPDATE OF enabled ON feature_overrides
WHEN NEW.key='favoriteProduct' AND OLD.enabled<>0 AND NEW.enabled=0
BEGIN
  UPDATE feature_overrides SET reset_revision=OLD.reset_revision+1 WHERE shop_id=NEW.shop_id AND key=NEW.key;
END;
