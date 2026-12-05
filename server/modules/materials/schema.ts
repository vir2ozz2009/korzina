import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { MaterialDraft, MaterialKind } from "../../../src/shared/contracts/materials";
import { products } from "../catalog/schema";
import { media } from "../media/schema";

export const materials = sqliteTable(
  "materials",
  {
    id: text("id").primaryKey(),
    kind: text("kind").$type<MaterialKind>().notNull(),
    data: text("data", { mode: "json" }).$type<MaterialDraft>().notNull(),
    photoId: text("photo_id").references(() => media.id),
    targetId: text("target_id"),
    targetName: text("target_name").notNull().default(""),
    published: integer("published", { mode: "boolean" }).notNull().default(false),
    expiresAt: integer("expires_at"),
    expired: integer("expired", { mode: "boolean" }).notNull().default(false),
    version: integer("version").notNull().default(0),
    position: integer("position").notNull(),
  },
  (t) => [
    index("materials_order_idx").on(t.kind, t.position, t.id),
    index("materials_target_idx").on(t.targetId),
    index("materials_photo_idx").on(t.photoId),
    index("materials_published_idx").on(t.published),
  ],
);
export const collectionProducts = sqliteTable(
  "collection_products",
  {
    collectionId: text("collection_id")
      .notNull()
      .references(() => materials.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.collectionId, t.productId] }),
    index("collection_products_order_idx").on(t.collectionId, t.position),
  ],
);
export const materialOrders = sqliteTable("material_orders", {
  kind: text("kind").primaryKey(),
  version: integer("version").notNull().default(0),
});
