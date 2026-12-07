import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
export const productReviews = sqliteTable(
  "product_reviews",
  {
    id: text("id").primaryKey(),
    customer: text("customer").notNull(),
    productId: text("product_id").notNull(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    pack: text("pack").notNull(),
    orderNumber: integer("order_number").notNull(),
    line: text("line").notNull(),
    stars: integer("stars").notNull(),
    comment: text("comment").notNull(),
    hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
    reply: text("reply"),
    replyActor: text("reply_actor"),
    createdAt: integer("created_at").notNull(),
    buyerUpdatedAt: integer("buyer_updated_at").notNull(),
    version: integer("version").notNull().default(0),
  },
  (t) => [
    uniqueIndex("reviews_customer_product").on(t.customer, t.productId),
    index("reviews_product_page").on(t.productId, t.buyerUpdatedAt, t.id),
    index("reviews_page").on(t.buyerUpdatedAt, t.id),
  ],
);
export const reviewState = sqliteTable("review_state", {
  id: integer("id").primaryKey(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
  comments: integer("comments", { mode: "boolean" }).notNull().default(true),
  version: integer("version").notNull().default(0),
  revision: integer("revision").notNull().default(0),
});
export const reviewTotals = sqliteTable("review_totals", {
  productId: text("product_id").primaryKey(),
  count: integer("count").notNull(),
  sum: integer("sum").notNull(),
});
