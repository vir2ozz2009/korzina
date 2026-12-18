CREATE TABLE table_bases (
 id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
 currency TEXT NOT NULL, fingerprint TEXT, result TEXT
);
--> statement-breakpoint
CREATE INDEX table_base_expiry ON table_bases(expires_at);
--> statement-breakpoint
CREATE TABLE table_base_rows (
 base TEXT NOT NULL REFERENCES table_bases(id) ON DELETE CASCADE,
 id TEXT NOT NULL, product TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(base,id)
);
--> statement-breakpoint
CREATE INDEX table_base_product ON table_base_rows(base,product,id);
--> statement-breakpoint
CREATE TABLE table_previews (
 id TEXT PRIMARY KEY, base TEXT NOT NULL REFERENCES table_bases(id) ON DELETE CASCADE,
 actor TEXT NOT NULL, fingerprint TEXT NOT NULL, expires_at INTEGER NOT NULL,
 warnings TEXT NOT NULL, issues TEXT NOT NULL, version TEXT NOT NULL, groups TEXT NOT NULL DEFAULT '[]', result TEXT, command_key TEXT, command_body TEXT
);
--> statement-breakpoint
CREATE INDEX table_preview_base ON table_previews(base);
--> statement-breakpoint
CREATE INDEX table_preview_expiry ON table_previews(expires_at);
--> statement-breakpoint
CREATE INDEX table_preview_command ON table_previews(actor,command_key) WHERE command_key IS NOT NULL;
--> statement-breakpoint
CREATE TABLE table_preview_rows (
 preview TEXT NOT NULL REFERENCES table_previews(id) ON DELETE CASCADE,
 row INTEGER NOT NULL, data TEXT NOT NULL, expectation TEXT NOT NULL DEFAULT '', PRIMARY KEY(preview,row)
);
--> statement-breakpoint
CREATE TABLE table_import_history (
 id TEXT PRIMARY KEY, actor TEXT NOT NULL, created_at INTEGER NOT NULL, added INTEGER NOT NULL, changed INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX table_history_time ON table_import_history(created_at,id);
--> statement-breakpoint
CREATE INDEX table_history_actor_time ON table_import_history(actor,created_at,id);
--> statement-breakpoint
CREATE TABLE table_import_changes (
 history TEXT NOT NULL REFERENCES table_import_history(id) ON DELETE CASCADE,
 position INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(history,position)
);
--> statement-breakpoint
CREATE INDEX orders_export_period ON orders(created_at,number);
