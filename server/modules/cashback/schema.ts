import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const cashbackAccounts = sqliteTable("cashback_accounts", {
  customer: text("customer").primaryKey(),
  currency: text("currency").notNull(),
  availableMinor: integer("available_minor").notNull().default(0),
  reservedMinor: integer("reserved_minor").notNull().default(0),
  correctionMinor: integer("correction_minor").notNull().default(0),
  revision: integer("revision").notNull().default(0),
});
export const cashbackEvents = sqliteTable(
  "cashback_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    customer: text("customer").notNull(),
    orderNumber: integer("order_number").notNull(),
    eventKey: text("event_key").notNull(),
    createdAt: integer("created_at").notNull(),
    kind: text("kind").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    correctionMinor: integer("correction_minor").notNull().default(0),
    reason: text("reason").notNull(),
  },
  (t) => [
    uniqueIndex("cashback_event_once").on(t.eventKey),
    index("cashback_history").on(t.customer, t.createdAt, t.id),
  ],
);
export const cashbackOrders = sqliteTable(
  "cashback_orders",
  {
    number: integer("number").primaryKey(),
    customer: text("customer").notNull(),
    state: text("state").notNull(),
    correctionMinor: integer("correction_minor").notNull().default(0),
  },
  (t) => [index("cashback_order_corrections").on(t.customer, t.correctionMinor, t.number)],
);
