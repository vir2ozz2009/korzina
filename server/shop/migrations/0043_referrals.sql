CREATE TABLE referral_links (token TEXT PRIMARY KEY NOT NULL, customer TEXT NOT NULL UNIQUE);
--> statement-breakpoint
CREATE TABLE referrals (id TEXT PRIMARY KEY NOT NULL, inviter TEXT NOT NULL, friend TEXT NOT NULL UNIQUE, ordinal INTEGER NOT NULL, accepted_at INTEGER NOT NULL, program_version INTEGER NOT NULL, discount_minor INTEGER NOT NULL, reward_minor INTEGER NOT NULL, friend_offer TEXT NOT NULL UNIQUE, reward_offer TEXT UNIQUE, reward_order INTEGER, rewarded_at INTEGER);
--> statement-breakpoint
CREATE INDEX referral_inviter_page ON referrals(inviter,accepted_at,id);
--> statement-breakpoint
CREATE TABLE referral_offer_origins (offer_id TEXT PRIMARY KEY NOT NULL, invitation TEXT NOT NULL, side TEXT NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX referral_issue_once ON referral_offer_origins(invitation,side);
--> statement-breakpoint
ALTER TABLE personal_offer_links ADD COLUMN source TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX referral_inviter_ordinal ON referrals(inviter,ordinal);
