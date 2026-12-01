CREATE TABLE `cashback_accounts` (
	`customer` text PRIMARY KEY NOT NULL,
	`currency` text NOT NULL,
	`available_minor` integer DEFAULT 0 NOT NULL,
	`reserved_minor` integer DEFAULT 0 NOT NULL,
	`correction_minor` integer DEFAULT 0 NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cashback_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`customer` text NOT NULL,
	`order_number` integer NOT NULL,
	`event_key` text NOT NULL,
	`created_at` integer NOT NULL,
	`kind` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`correction_minor` integer DEFAULT 0 NOT NULL,
	`reason` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cashback_event_once` ON `cashback_events` (`event_key`);--> statement-breakpoint
CREATE INDEX `cashback_history` ON `cashback_events` (`customer`,`created_at`,`id`);--> statement-breakpoint
CREATE TABLE `cashback_orders` (
	`number` integer PRIMARY KEY NOT NULL,
	`customer` text NOT NULL,
	`state` text NOT NULL,
	`correction_minor` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `cashback_order_corrections` ON `cashback_orders` (`customer`,`correction_minor`,`number`);--> statement-breakpoint
ALTER TABLE `carts` ADD `cashback_selection` text;
