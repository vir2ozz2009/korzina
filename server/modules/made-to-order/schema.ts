import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
export const applications = sqliteTable(
  "applications",
  {
    id: text("id").primaryKey(),
    customer: text("customer").notNull(),
    productId: text("product_id").notNull(),
    name: text("name").notNull(),
    image: text("image"),
    customerName: text("customer_name"),
    initialText: text("initial_text").notNull(),
    currency: text("currency").notNull(),
    open: integer("open").notNull().default(1),
    revision: integer("revision").notNull().default(0),
    lastAt: integer("last_at").notNull(),
    lastSide: text("last_side").notNull().default("buyer"),
    buyerSeen: integer("buyer_seen").notNull().default(0),
    sellerSeen: integer("seller_seen").notNull().default(0),
    buyerUnread: integer("buyer_unread").notNull().default(0),
    sellerUnread: integer("seller_unread").notNull().default(0),
    preview: text("preview").notNull().default(""),
    offerId: text("offer_id"),
    currentOrder: integer("current_order"),
  },
  (t) => [
    uniqueIndex("applications_open").on(t.customer, t.productId).where(sql`${t.open}=1`),
    index("applications_customer_page").on(t.customer, t.lastAt, t.id),
    index("applications_seller_page").on(t.lastAt, t.id),
  ],
);
export const applicationOffers = sqliteTable(
  "application_offers",
  {
    id: text("id").primaryKey(),
    applicationId: text("application_id")
      .notNull()
      .references(() => applications.id),
    amountMinor: integer("amount_minor").notNull(),
    description: text("description").notNull(),
    createdAt: integer("created_at").notNull(),
    usedOrder: integer("used_order"),
  },
  (t) => [index("application_offers_application").on(t.applicationId)],
);
export const applicationEvents = sqliteTable(
  "application_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    applicationId: text("application_id")
      .notNull()
      .references(() => applications.id),
    actor: text("actor").notNull(),
    side: text("side").notNull(),
    kind: text("kind").notNull(),
    details: text("details").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("application_events_history").on(t.applicationId, t.id),
    index("application_events_rate").on(t.applicationId, t.actor, t.createdAt),
  ],
);
export const productMessagesOutbox = sqliteTable(
  "product_messages_outbox",
  {
    id: text("id").notNull(),
    recipient: text("recipient").notNull(),
    kind: text("kind").notNull(),
    source: text("source").notNull(),
    details: text("details").notNull(),
    dueAt: integer("due_at").notNull(),
    attempts: integer("attempts").notNull().default(0),
    outcome: text("outcome"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.id, t.recipient] }),
    index("product_messages_due").on(t.dueAt).where(sql`${t.outcome} IS NULL`),
  ],
);
