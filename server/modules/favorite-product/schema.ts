import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const favoriteProductChoices = sqliteTable("favorite_product_choices", {
  customer: text("customer").primaryKey().notNull(),
  revision: integer("revision").notNull(),
  state: text("state").notNull(),
});

export const favoriteProductProgramEvents = sqliteTable("favorite_product_program_events", {
  revision: integer("revision").primaryKey(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  createdAt: integer("created_at").notNull(),
  state: text("state").notNull(),
});

export const favoriteProductPurchases = sqliteTable(
  "favorite_product_purchases",
  {
    number: integer("number").primaryKey(),
    customer: text("customer").notNull(),
    qualifiedAt: integer("qualified_at"),
    amountMinor: integer("amount_minor").notNull(),
  },
  (t) => [index("favorite_product_purchase_window").on(t.customer, t.qualifiedAt, t.amountMinor)],
);
