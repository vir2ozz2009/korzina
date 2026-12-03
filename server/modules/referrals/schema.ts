import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
export const referralLinks = sqliteTable("referral_links", {
  token: text("token").primaryKey(),
  customer: text("customer").notNull().unique(),
});
export const referrals = sqliteTable(
  "referrals",
  {
    id: text("id").primaryKey(),
    inviter: text("inviter").notNull(),
    friend: text("friend").notNull().unique(),
    ordinal: integer("ordinal").notNull(),
    acceptedAt: integer("accepted_at").notNull(),
    programVersion: integer("program_version").notNull(),
    discountMinor: integer("discount_minor").notNull(),
    rewardMinor: integer("reward_minor").notNull(),
    friendOffer: text("friend_offer").notNull().unique(),
    rewardOffer: text("reward_offer").unique(),
    rewardOrder: integer("reward_order"),
    rewardedAt: integer("rewarded_at"),
  },
  (t) => [
    index("referral_inviter_page").on(t.inviter, t.acceptedAt, t.id),
    uniqueIndex("referral_inviter_ordinal").on(t.inviter, t.ordinal),
  ],
);
export const referralOfferOrigins = sqliteTable(
  "referral_offer_origins",
  {
    offerId: text("offer_id").primaryKey(),
    invitation: text("invitation").notNull(),
    side: text("side").notNull(),
  },
  (t) => [uniqueIndex("referral_issue_once").on(t.invitation, t.side)],
);
