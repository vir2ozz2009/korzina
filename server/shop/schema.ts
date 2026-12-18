export {
  applicationEvents,
  applicationOffers,
  applications,
  productMessagesOutbox,
} from "../modules/made-to-order/schema";
export { restockAsks, restockWaves } from "../modules/restock/schema";

import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export { broadcastReceipts, broadcasts } from "../modules/broadcasts/schema";
export { carts } from "../modules/cart/schema";
export { cashbackAccounts, cashbackEvents, cashbackOrders } from "../modules/cashback/schema";
export { brands, catalogState, categories, productPhotos, products, variants } from "../modules/catalog/schema";
export {
  buyerOrderEvents,
  buyerOrderRevisions,
  checkoutQuotes,
  checkoutReceipts,
  orderNotificationOutbox,
  orderOutbox,
  orderReceiptHistory,
  orders,
  sellerOrderIndex,
} from "../modules/checkout/schema";
export {
  favoriteProductChoices,
  favoriteProductProgramEvents,
  favoriteProductPurchases,
} from "../modules/favorite-product/schema";
export { favorites } from "../modules/favorites/schema";
export { collectionProducts, materialOrders, materials } from "../modules/materials/schema";
export { media, mediaUsage } from "../modules/media/schema";
export {
  personalBatchRevocations,
  personalBatchRevokeItems,
  personalIssueBatches,
  personalIssueBatchItems,
  personalOfferEvents,
  personalOfferLinks,
  promoOffers,
  promoUses,
} from "../modules/promo/schema";
export { referralLinks, referralOfferOrigins, referrals } from "../modules/referrals/schema";
export { productReviews, reviewState, reviewTotals } from "../modules/reviews/schema";

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const idempotency = sqliteTable(
  "idempotency",
  {
    scope: text("scope").notNull(),
    key: text("key").notNull(),
    fingerprint: text("fingerprint").notNull(),
    response: text("response").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.scope, table.key] }), index("idempotency_created_idx").on(table.createdAt)],
);

export const sessions = sqliteTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    subject: text("subject").notNull(),
    kind: text("kind", { enum: ["guest", "telegram"] }).notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  (t) => [index("sessions_expiry_idx").on(t.expiresAt), index("sessions_subject_idx").on(t.subject, t.expiresAt)],
);

export const receivingSeats = sqliteTable(
  "receiving_seats",
  {
    method: text("method").notNull(),
    date: text("date").notNull(),
    slot: text("slot").notNull(),
    booked: integer("booked").notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.method, table.date, table.slot] }),
    index("receiving_seats_expiry").on(table.expiresAt),
  ],
);

export const customerTelegramExchanges = sqliteTable(
  "customer_telegram_exchanges",
  {
    id: text("id").primaryKey(),
    owner: text("owner").notNull(),
    telegramSubject: text("telegram_subject"),
    watchOrder: integer("watch_order"),
    requiresMerge: integer("requires_merge").notNull().default(0),
    returnUrl: text("return_url"),
    completedAt: integer("completed_at"),
    expiresAt: integer("expires_at").notNull(),
  },
  (table) => [index("customer_telegram_exchange_expiry").on(table.expiresAt)],
);

export { regularSubscriptions } from "../modules/regular-orders/schema";

export {
  tableBaseRows,
  tableBases,
  tableImportChanges,
  tableImportHistory,
  tablePreviewRows,
  tablePreviews,
} from "../modules/seller-tables/schema";
