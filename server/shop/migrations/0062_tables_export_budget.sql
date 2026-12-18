-- Completed history needs a period index. Active orders already have a stage index.
-- Keeping newly placed orders out of this index preserves the checkout write budget.
DROP INDEX orders_export_period;
--> statement-breakpoint
CREATE INDEX orders_export_period ON orders(created_at,number) WHERE status IN ('completed','cancelled');
