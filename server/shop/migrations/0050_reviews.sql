ALTER TABLE catalog_state ADD COLUMN reviews_enabled INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE variants ADD COLUMN rating_count INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE variants ADD COLUMN rating_sum INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE review_state(id INTEGER PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0, comments INTEGER NOT NULL DEFAULT 1, version INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
INSERT INTO review_state(id) VALUES(1);
--> statement-breakpoint
CREATE TABLE product_reviews(id TEXT PRIMARY KEY, customer TEXT NOT NULL, product_id TEXT NOT NULL, name TEXT NOT NULL, name_key TEXT NOT NULL, pack TEXT NOT NULL, order_number INTEGER NOT NULL, line TEXT NOT NULL, stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5), comment TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, reply TEXT, reply_actor TEXT, created_at INTEGER NOT NULL, buyer_updated_at INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE UNIQUE INDEX reviews_customer_product ON product_reviews(customer,product_id);
--> statement-breakpoint
CREATE INDEX reviews_product_page ON product_reviews(product_id,buyer_updated_at,id);
--> statement-breakpoint
CREATE INDEX reviews_page ON product_reviews(buyer_updated_at,id);
--> statement-breakpoint
CREATE TABLE review_totals(product_id TEXT PRIMARY KEY, count INTEGER NOT NULL, sum INTEGER NOT NULL);
--> statement-breakpoint
CREATE TRIGGER reviews_insert AFTER INSERT ON product_reviews BEGIN
 UPDATE variants SET rating_count=rating_count+1,rating_sum=rating_sum+NEW.stars WHERE product_id=NEW.product_id;
 INSERT INTO review_totals(product_id,count,sum) VALUES(NEW.product_id,1,NEW.stars) ON CONFLICT(product_id) DO UPDATE SET count=count+1,sum=sum+NEW.stars;
 UPDATE review_state SET revision=revision+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER reviews_delete AFTER DELETE ON product_reviews BEGIN
 UPDATE variants SET rating_count=rating_count-1,rating_sum=rating_sum-OLD.stars WHERE product_id=OLD.product_id;
 UPDATE review_totals SET count=count-1,sum=sum-OLD.stars WHERE product_id=OLD.product_id;
 DELETE FROM review_totals WHERE product_id=OLD.product_id AND count=0;
 UPDATE review_state SET revision=revision+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER reviews_update AFTER UPDATE ON product_reviews BEGIN
 UPDATE variants SET rating_sum=rating_sum+NEW.stars-OLD.stars WHERE product_id=NEW.product_id AND NEW.stars<>OLD.stars;
 UPDATE review_totals SET sum=sum+NEW.stars-OLD.stars WHERE product_id=NEW.product_id;
 UPDATE review_state SET revision=revision+1 WHERE id=1;
END;

--> statement-breakpoint
CREATE TRIGGER reviews_settings AFTER UPDATE OF enabled ON review_state WHEN NEW.enabled<>OLD.enabled BEGIN
 UPDATE catalog_state SET reviews_enabled=NEW.enabled WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER variants_rating_insert AFTER INSERT ON variants BEGIN
 UPDATE variants SET rating_count=coalesce((SELECT count FROM review_totals WHERE product_id=NEW.product_id),0),
 rating_sum=coalesce((SELECT sum FROM review_totals WHERE product_id=NEW.product_id),0) WHERE id=NEW.id;
END;
