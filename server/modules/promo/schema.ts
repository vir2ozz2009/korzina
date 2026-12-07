import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { orders } from "../checkout/schema";

export const promoOffers = sqliteTable(
  "promo_offers",
  {
    id: text("id").primaryKey().notNull(),
    revision: integer("revision").notNull(),
    state: text("state", { enum: ["draft", "published", "disabled"] }).notNull(),
    kind: text("kind", { enum: ["automatic", "code"] }).notNull(),
    code: text("code"),
    startsAt: integer("starts_at"),
    endsAt: integer("ends_at"),
    terms: text("terms", { mode: "json" }).$type<PromoTerms>().notNull(),
    actor: text("actor").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    index("promo_active_idx").on(t.state, t.kind, t.code, t.endsAt, t.startsAt),
    check("promo_state_valid", sql`${t.state} IN ('draft','published','disabled')`),
    check("promo_kind_valid", sql`${t.kind} IN ('automatic','code')`),
  ],
);

export const promoUses = sqliteTable(
  "promo_uses",
  {
    orderNumber: integer("order_number")
      .notNull()
      .references(() => orders.number, { onDelete: "cascade" }),
    offerId: text("offer_id")
      .notNull()
      .references(() => promoOffers.id),
    customer: text("customer"),
    purchaseNumber: integer("purchase_number"),
    amountMinor: integer("amount_minor").notNull(),
    releasedAt: integer("released_at"),
    eventId: text("event_id"),
  },
  (t) => [
    primaryKey({ columns: [t.orderNumber, t.offerId] }),
    index("promo_offer_uses_idx").on(t.offerId, t.customer).where(sql`${t.releasedAt} IS NULL`),
    index("promo_reporting_idx").on(t.offerId, t.orderNumber),
    uniqueIndex("promo_purchase_right_idx")
      .on(t.customer, t.purchaseNumber)
      .where(sql`${t.releasedAt} IS NULL AND ${t.purchaseNumber} IS NOT NULL`),
  ],
);

export const personalOfferLinks = sqliteTable(
  "personal_offer_links",
  {
    notifyTelegram: integer("notify_telegram", { mode: "boolean" }).notNull().default(false),
    notificationReason: text("notification_reason"),
    offerId: text("offer_id")
      .primaryKey()
      .notNull()
      .references(() => promoOffers.id),
    customer: text("customer").notNull(),
    goal: text("goal", { enum: ["next", "permanent"] }).notNull(),
    issuedAt: integer("issued_at").notNull(),
    source: text("source", { enum: ["referral"] }),
  },
  (t) => [index("personal_offer_customer").on(t.customer, t.offerId)],
);

export const personalOfferEvents = sqliteTable(
  "personal_offer_events",
  {
    id: text("id").primaryKey().notNull(),
    offerId: text("offer_id")
      .notNull()
      .references(() => personalOfferLinks.offerId),
    event: text("event").notNull(),
    orderNumber: integer("order_number").references(() => orders.number),
    relatedOfferId: text("related_offer_id").references(() => promoOffers.id),
    actor: text("actor").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("personal_offer_events_offer").on(t.offerId, t.createdAt, t.id)],
);

export const personalIssueBatches = sqliteTable("personal_issue_batches", {
  id: text("id").primaryKey().notNull(),
  actor: text("actor").notNull(),
  terms: text("terms").notNull(),
  createdAt: integer("created_at").notNull(),
});
export const personalIssueBatchItems = sqliteTable(
  "personal_issue_batch_items",
  {
    batchId: text("batch_id")
      .notNull()
      .references(() => personalIssueBatches.id),
    recipientId: text("recipient_id").notNull(),
    state: text("state").notNull(),
    offerId: text("offer_id").references(() => promoOffers.id),
    error: text("error"),
  },
  (t) => [
    primaryKey({ columns: [t.batchId, t.recipientId] }),
    index("personal_batch_pending").on(t.batchId, t.state, t.recipientId),
    index("personal_batch_offer").on(t.offerId),
  ],
);

export const personalBatchRevocations = sqliteTable("personal_batch_revocations", {
  id: text("id").primaryKey().notNull(),
  batchId: text("batch_id")
    .notNull()
    .references(() => personalIssueBatches.id),
  createdAt: integer("created_at").notNull(),
});
export const personalBatchRevokeItems = sqliteTable(
  "personal_batch_revoke_items",
  {
    revocationId: text("revocation_id")
      .notNull()
      .references(() => personalBatchRevocations.id),
    offerId: text("offer_id")
      .notNull()
      .references(() => promoOffers.id),
    expectedRevision: integer("expected_revision").notNull(),
    state: text("state").notNull(),
    error: text("error"),
  },
  (t) => [
    primaryKey({ columns: [t.revocationId, t.offerId] }),
    index("personal_batch_revoke_pending").on(t.revocationId, t.state, t.offerId),
  ],
);
