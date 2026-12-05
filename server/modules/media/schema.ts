import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { ContentBox, CropPosition, MediaPurpose } from "../../../src/shared/contracts/media";
import type { PhotoProfile } from "../../../src/shared/material-photo";

export const media = sqliteTable(
  "media",
  {
    id: text("id").primaryKey(),
    owner: text("owner").notNull(),
    purpose: text("purpose").$type<MediaPurpose>().notNull(),
    status: text("status", { enum: ["temp", "attached", "deleted"] }).notNull(),
    ready: integer("ready", { mode: "boolean" }).notNull().default(false),
    bytes: integer("bytes").notNull(),
    mime: text("mime").notNull(),
    edgeColor: text("edge_color"),
    materialProfile: text("material_profile", { mode: "json" }).$type<PhotoProfile>(),
    contentBox: text("content_box", { mode: "json" }).$type<ContentBox>(),
    cropPosition: text("crop_position", { mode: "json" }).$type<CropPosition>(),
    width: integer("width"),
    height: integer("height"),
    requestKey: text("request_key").notNull(),
    fingerprint: text("fingerprint").notNull(),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at"),
  },
  (table) => [
    index("media_expiry_idx").on(table.expiresAt),
    uniqueIndex("media_request_idx").on(table.owner, table.requestKey),
  ],
);

export type MediaRecord = typeof media.$inferSelect;

export const mediaUsage = sqliteTable("media_usage", {
  id: integer("id").primaryKey(),
  bytes: integer("bytes").notNull().default(0),
});
