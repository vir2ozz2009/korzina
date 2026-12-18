import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
export const tableBases = sqliteTable(
  "table_bases",
  {
    id: text("id").primaryKey(),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
    currency: text("currency").notNull(),
    fingerprint: text("fingerprint"),
    result: text("result"),
  },
  (t) => [index("table_base_expiry").on(t.expiresAt)],
);
export const tableBaseRows = sqliteTable(
  "table_base_rows",
  {
    base: text("base")
      .notNull()
      .references(() => tableBases.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    product: text("product").notNull(),
    data: text("data").notNull(),
  },
  (t) => [primaryKey({ columns: [t.base, t.id] }), index("table_base_product").on(t.base, t.product, t.id)],
);
export const tablePreviews = sqliteTable(
  "table_previews",
  {
    id: text("id").primaryKey(),
    base: text("base")
      .notNull()
      .references(() => tableBases.id, { onDelete: "cascade" }),
    actor: text("actor").notNull(),
    fingerprint: text("fingerprint").notNull(),
    expiresAt: integer("expires_at").notNull(),
    warnings: text("warnings").notNull(),
    issues: text("issues").notNull(),
    version: text("version").notNull(),
    groups: text("groups").notNull().default("[]"),
    result: text("result"),
    commandKey: text("command_key"),
    commandBody: text("command_body"),
  },
  (t) => [
    index("table_preview_expiry").on(t.expiresAt),
    index("table_preview_base").on(t.base),
    index("table_preview_command").on(t.actor, t.commandKey).where(sql`${t.commandKey} IS NOT NULL`),
  ],
);
export const tablePreviewRows = sqliteTable(
  "table_preview_rows",
  {
    preview: text("preview")
      .notNull()
      .references(() => tablePreviews.id, { onDelete: "cascade" }),
    row: integer("row").notNull(),
    data: text("data").notNull(),
    expectation: text("expectation").notNull().default(""),
  },
  (t) => [primaryKey({ columns: [t.preview, t.row] })],
);
export const tableImportHistory = sqliteTable(
  "table_import_history",
  {
    id: text("id").primaryKey(),
    actor: text("actor").notNull(),
    createdAt: integer("created_at").notNull(),
    added: integer("added").notNull(),
    changed: integer("changed").notNull(),
  },
  (t) => [
    index("table_history_time").on(t.createdAt, t.id),
    index("table_history_actor_time").on(t.actor, t.createdAt, t.id),
  ],
);
export const tableImportChanges = sqliteTable(
  "table_import_changes",
  {
    history: text("history")
      .notNull()
      .references(() => tableImportHistory.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    data: text("data").notNull(),
  },
  (t) => [primaryKey({ columns: [t.history, t.position] })],
);
