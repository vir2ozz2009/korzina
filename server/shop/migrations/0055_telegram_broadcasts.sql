CREATE TABLE `broadcast_receipts` (
	`broadcast` text NOT NULL,
	`chat` text NOT NULL,
	`message_id` integer NOT NULL,
	`sent_at` integer NOT NULL,
	`deleted` integer DEFAULT 0 NOT NULL,
	`delete_outcome` text,
	`due_at` integer DEFAULT 0 NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`broadcast`, `chat`),
	FOREIGN KEY (`broadcast`) REFERENCES `broadcasts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `broadcast_delete_due` ON `broadcast_receipts` (`delete_outcome`,`due_at`);--> statement-breakpoint
CREATE TABLE `broadcasts` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`request_key` text,
	`fingerprint` text NOT NULL,
	`message` text NOT NULL,
	`bot` text NOT NULL,
	`encrypted` text,
	`photo_id` text,
	`total` integer NOT NULL,
	`delivered` integer DEFAULT 0 NOT NULL,
	`deleted` integer DEFAULT 0 NOT NULL,
	`deletion_requested` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`retire_at` integer NOT NULL,
	FOREIGN KEY (`photo_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `broadcast_request` ON `broadcasts` (`actor`,`request_key`);--> statement-breakpoint
CREATE INDEX `broadcast_retire` ON `broadcasts` (`retire_at`);
