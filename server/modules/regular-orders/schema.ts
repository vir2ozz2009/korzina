import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Durable customer preference + current countdown. One row per participating account;
// retained on disable, like other program choices, never an append-only event log.
export const regularSubscriptions = sqliteTable(
  "regular_subscriptions",
  {
    customer: text("customer").primaryKey(),
    enabled: integer("enabled").notNull().default(0),
    period: integer("period").notNull().default(7),
    version: integer("version").notNull().default(0),
    lastOrder: integer("last_order").notNull(),
    lastCreated: integer("last_created").notNull(),
    dueAt: integer("due_at"),
    processed: integer("processed").notNull().default(0),
    issued: integer("issued").notNull().default(0),
    offerId: text("offer_id"),
    token: text("token").notNull().unique(),
  },
  (t) => [index("regular_due").on(t.enabled, t.dueAt)],
);
