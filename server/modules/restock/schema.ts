import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
export const restockWaves = sqliteTable("restock_waves", {
  variantId: text("variant_id").primaryKey(),
  wave: integer("wave").notNull().default(0),
});
export const restockAsks = sqliteTable(
  "restock_asks",
  {
    variantId: text("variant_id").notNull(),
    customer: text("customer").notNull(),
    wave: integer("wave").notNull(),
    revision: integer("revision").notNull().default(0),
    selected: integer("selected").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.variantId, t.customer] }),
    index("restock_asks_customer").on(t.customer, t.variantId),
  ],
);
