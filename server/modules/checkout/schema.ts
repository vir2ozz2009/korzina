import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const checkoutQuotes = sqliteTable(
  "checkout_quotes",
  {
    id: text("id").primaryKey(),
    customer: text("customer").notNull(),
    snapshot: text("snapshot").notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  (table) => [index("checkout_quote_expiry").on(table.expiresAt)],
);

export const checkoutReceipts = sqliteTable(
  "checkout_receipts",
  {
    mediaId: text("media_id").primaryKey(),
    customer: text("customer").notNull(),
    quotedTotalMinor: integer("quoted_total_minor").notNull(),
    paymentSettings: text("payment_settings").notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  (table) => [index("checkout_receipt_expiry").on(table.expiresAt)],
);

export const orders = sqliteTable(
  "orders",
  {
    number: integer("number").primaryKey({ autoIncrement: true }),
    customer: text("customer").notNull(),
    createdAt: integer("created_at").notNull(),
    status: text("status").notNull(),
    version: integer("version").notNull().default(0),
    paymentStatus: text("payment_status").notNull(),
    proofMediaId: text("proof_media_id"),
    snapshot: text("snapshot").notNull(),
    placedSnapshot: text("placed_snapshot"),
    fulfillmentState: text("fulfillment_state").notNull().default("{}"),
  },
  (table) => [
    index("orders_customer_number").on(table.customer, table.number),
    index("orders_export_period")
      .on(table.createdAt, table.number)
      .where(sql`${table.status} IN ('completed','cancelled')`),
    uniqueIndex("orders_proof_once").on(table.proofMediaId),
  ],
);

export const orderOutbox = sqliteTable("order_outbox", {
  orderNumber: integer("order_number")
    .primaryKey()
    .references(() => orders.number),
  event: text("event").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const buyerOrderRevisions = sqliteTable(
  "buyer_order_revisions",
  {
    customer: text("customer").primaryKey(),
    revision: integer("revision").notNull(),
    customerRef: text("customer_ref"),
  },
  (table) => [uniqueIndex("buyer_order_customer_ref").on(table.customerRef)],
);

export const orderReceiptHistory = sqliteTable(
  "order_receipt_history",
  {
    sequence: integer("sequence").primaryKey({ autoIncrement: true }),
    orderNumber: integer("order_number")
      .notNull()
      .references(() => orders.number),
    mediaId: text("media_id").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("order_receipts_number").on(table.orderNumber, table.sequence)],
);

export const buyerOrderEvents = sqliteTable(
  "buyer_order_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderNumber: integer("order_number")
      .notNull()
      .references(() => orders.number),
    actor: text("actor").notNull(),
    event: text("event").notNull(),
    createdAt: integer("created_at").notNull(),
    reason: text("reason"),
    details: text("details"),
  },
  (table) => [index("buyer_order_events_number").on(table.orderNumber, table.id)],
);

export const sellerOrderIndex = sqliteTable(
  "seller_order_index",
  {
    number: integer("number")
      .primaryKey()
      .references(() => orders.number),
    stage: text("stage").notNull(),
    method: text("method").notNull(),
    receivingAt: text("receiving_at").notNull(),
    createdAt: integer("created_at").notNull(),
    name: text("name"),
    phone: text("phone"),
    currency: text("currency").notNull(),
    totalMinor: integer("total_minor").notNull(),
    paymentStatus: text("payment_status").notNull(),
    packed: integer("packed").notNull(),
    lines: integer("lines").notNull(),
    revision: integer("revision").notNull().default(0),
    debtMinor: integer("debt_minor").notNull().default(0),
    refundMinor: integer("refund_minor").notNull().default(0),
    regular: integer("regular").notNull().default(0),
    nameKey: text("name_key"),
  },
  (table) => [
    index("seller_orders_stage_time").on(table.stage, table.receivingAt, table.number),
    index("seller_orders_regular_stage_time")
      .on(table.regular, table.stage, table.receivingAt, table.number)
      .where(sql`${table.regular}=1`),
  ],
);

export const orderNotificationOutbox = sqliteTable(
  "order_notification_outbox",
  {
    eventKey: text("event_key").primaryKey(),
    kind: text("kind").notNull(),
    orderNumber: integer("order_number")
      .notNull()
      .references(() => orders.number),
    recipient: text("recipient").notNull(),
    amount: integer("amount").notNull(),
    currency: text("currency").notNull(),
    dueAt: integer("due_at").notNull(),
    attempts: integer("attempts").notNull().default(0),
  },
  (table) => [index("order_notification_due").on(table.dueAt)],
);
