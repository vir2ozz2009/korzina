import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { media } from "../media/schema";

export const broadcasts = sqliteTable(
  "broadcasts",
  {
    id: text("id").primaryKey(),
    actor: text("actor").notNull(),
    requestKey: text("request_key"),
    fingerprint: text("fingerprint").notNull(),
    message: text("message").notNull(),
    bot: text("bot").notNull(),
    encrypted: text("encrypted"),
    photoId: text("photo_id").references(() => media.id),
    total: integer("total").notNull(),
    delivered: integer("delivered").notNull().default(0),
    deleted: integer("deleted").notNull().default(0),
    deletionRequested: integer("deletion_requested").notNull().default(0),
    createdAt: integer("created_at").notNull(),
    retireAt: integer("retire_at").notNull(),
  },
  (t) => [uniqueIndex("broadcast_request").on(t.actor, t.requestKey), index("broadcast_retire").on(t.retireAt)],
);
export const broadcastReceipts = sqliteTable(
  "broadcast_receipts",
  {
    broadcast: text("broadcast")
      .notNull()
      .references(() => broadcasts.id),
    chat: text("chat").notNull(),
    messageId: integer("message_id").notNull(),
    sentAt: integer("sent_at").notNull(),
    deleted: integer("deleted").notNull().default(0),
    deleteOutcome: text("delete_outcome"),
    dueAt: integer("due_at").notNull().default(0),
    attempts: integer("attempts").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.broadcast, t.chat] }), index("broadcast_delete_due").on(t.deleteOutcome, t.dueAt)],
);
