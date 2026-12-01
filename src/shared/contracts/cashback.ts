import { z } from "zod";

const minor = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const cashbackTerms = z.strictObject({
  rateBps: z.number().int().min(1).max(10000),
  limitBps: z.number().int().min(1).max(10000),
});
export type CashbackTerms = z.infer<typeof cashbackTerms>;
export const cashbackProgram = z.object({
  publishedRevision: z.number().int().nonnegative().optional(),
  revision: z.number().int().nonnegative(),
  status: z.enum(["draft", "active", "paused"]),
  draft: cashbackTerms.nullable(),
  published: cashbackTerms.nullable(),
});
export type CashbackProgram = z.infer<typeof cashbackProgram>;
export const cashbackUnit = z.object({
  id: z.string(),
  variantId: z.string(),
  unitIndex: z.number().int().nonnegative(),
  goodsMinor: minor,
  spendMinor: minor,
  moneyMinor: minor,
  eligible: z.boolean(),
  promotionGroup: z.boolean().optional(),
});
export type CashbackUnit = z.infer<typeof cashbackUnit>;
export const cashbackSnapshot = z.object({
  programRevision: z.number().int().nonnegative(),
  rateBps: z.number().int(),
  limitBps: z.number().int(),
  mode: z.enum(["earn", "spend"]),
  spendMinor: minor,
  earnMinor: minor,
  units: z.array(cashbackUnit),
  reservedMinor: minor.optional(),
  spentMinor: minor.optional(),
  restoredMinor: minor.optional(),
  creditedMinor: minor.optional(),
  correctionMinor: minor.optional(),
});
export type CashbackSnapshot = z.infer<typeof cashbackSnapshot>;
export const cashbackQuote = z.object({
  status: z.enum(["draft", "active", "paused"]),
  programRevision: z.number().int(),
  accountRevision: z.number().int(),
  rateBps: z.number().int(),
  limitBps: z.number().int(),
  availableMinor: minor,
  reservedMinor: minor,
  eligibleMinor: minor,
  maximumMinor: minor,
  spendMinor: minor,
  earnMinor: minor,
  requestedMinor: minor.nullable(),
  withoutDiscounts: z.boolean(),
  needsConfirmation: z.boolean(),
  units: z.array(cashbackUnit),
});
export type CashbackQuote = z.infer<typeof cashbackQuote>;
export const cashbackSelection = z.strictObject({
  mode: z.enum(["earn", "spend"]),
  amountMinor: minor.nullable(),
  withoutDiscounts: z.boolean().default(false),
});
export type CashbackSelection = z.infer<typeof cashbackSelection>;
export const cashbackAccount = z.object({
  currency: z.string(),
  availableMinor: minor,
  reservedMinor: minor,
  correctionMinor: minor,
  revision: z.number().int(),
});
export type CashbackAccount = z.infer<typeof cashbackAccount>;
export const cashbackHistoryItem = z.object({
  id: z.number().int(),
  orderNumber: z.number().int(),
  createdAt: z.number(),
  kind: z.string(),
  amountMinor: z.number().int(),
  correctionMinor: minor,
  reason: z.string(),
});
export const cashbackBalance = z.object({
  account: cashbackAccount,
  program: cashbackProgram,
  history: z.array(cashbackHistoryItem),
  cursor: z.string().nullable(),
});
export type CashbackBalance = z.infer<typeof cashbackBalance>;
