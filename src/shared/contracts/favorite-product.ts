import { z } from "zod";
import type { CatalogImage } from "./catalog";

const id = z.string().min(1).max(120);
const days = z.number().int().min(1).max(3_652_058);
const revision = z.number().int().nonnegative();
const assortment = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("all") }),
  z.strictObject({ mode: z.literal("selected"), productIds: z.array(id) }),
]);
export const favoriteProductTerms = z.strictObject({
  rateBps: z.number().int().min(1).max(10_000).describe("Ставка скидки в сотых долях процента, 1–10000"),
  assortment: assortment.describe("Все подходящие товары либо список стабильных productId магазина"),
  startMode: z.enum(["immediate", "next-day"]).describe("Сразу либо с начала следующего дня магазина"),
  threshold: z
    .strictObject({
      amountMinor: z.number().int().positive().describe("Минимальная сумма покупок в minor валюты магазина"),
      windowDays: days.describe("Включая текущий календарный день магазина"),
    })
    .nullable(),
  durationDays: days.nullable().describe("Срок скидки в календарных днях; null — без срока"),
  changeDays: days.describe("Не чаще одного раза в указанное число календарных дней"),
});
export const favoriteProductDraft = favoriteProductTerms.partial().extend({
  durationMode: z.literal("finite").optional(),
  threshold: favoriteProductTerms.shape.threshold.unwrap().partial().nullable().optional(),
});
export type FavoriteProductTerms = z.infer<typeof favoriteProductTerms>;
export type FavoriteProductDraft = z.infer<typeof favoriteProductDraft>;

export const favoriteProductDefaults: FavoriteProductTerms = {
  rateBps: 2000,
  assortment: { mode: "all" },
  startMode: "immediate",
  threshold: null,
  durationDays: null,
  changeDays: 1,
};

export const favoriteProgramCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("save"), expectedRevision: revision, terms: favoriteProductDraft }),
  z.strictObject({
    action: z.literal("publish"),
    expectedRevision: revision,
    terms: favoriteProductTerms.extend({
      assortment: z.discriminatedUnion("mode", [
        z.strictObject({ mode: z.literal("all") }),
        z.strictObject({ mode: z.literal("selected"), productIds: z.array(id).min(1) }),
      ]),
    }),
  }),
  z.strictObject({ action: z.enum(["disable", "enable"]), expectedRevision: revision }),
]);
export type FavoriteProgram = {
  status: "draft" | "active" | "disabled";
  revision: number;
  publishedRevision: number | null;
  draft: FavoriteProductDraft | null;
  published: FavoriteProductTerms | null;
};
export type SellerFavoriteProgram = FavoriteProgram & {
  selectedNames?: Record<string, string>;
  defaults: FavoriteProductTerms;
  timeZone: string;
  currency: string;
};
export type FavoriteAssignment = {
  productId: string;
  confirmedAt: number;
  startAt: number;
  endAt: number | null;
  timeZone: string;
  nextChangeAt: number;
  programRevision: number;
  terms: Pick<FavoriteProductTerms, "startMode" | "durationDays" | "changeDays">;
};
export type FavoriteAssignmentView = FavoriteAssignment & {
  unavailable: boolean;
  variantId?: string | null;
  soldOut?: boolean;
  effectiveEndAt: number | null;
  name: string | null;
  image: CatalogImage | null;
};
export type FavoriteParticipation = NonNullable<FavoriteProductTerms["threshold"]> & {
  checkedAt: number;
  fromAt: number;
  fromDate: string;
  toDate: string;
  countedMinor: number;
  missingMinor: number | null;
  uncertainMinor: number;
};
export type FavoriteChoiceReason =
  | "program-disabled"
  | "purchases-required"
  | "purchases-uncertain"
  | "change-too-early"
  | "not-renewable"
  | "unavailable"
  | null;
export type FavoriteProductStatus = {
  program: FavoriteProductTerms | null;
  programRevision: number | null;
  choiceRevision: number;
  hasSelection: boolean;
  current: FavoriteAssignmentView | null;
  future: FavoriteAssignmentView | null;
  activeProductId: string | null;
  nextChangeAt: number | null;
  changeAllowedAt: number | null;
  timeZone: string;
  currency: string;
  participation: FavoriteParticipation | null;
  canChoose: boolean;
  canChange: boolean;
  canRenew: boolean;
  reason: FavoriteChoiceReason;
};

export const favoriteListInput = z.object({
  q: z.string().trim().max(120).optional(),
  cursor: z.string().min(1).max(1200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(24),
});
export type FavoriteVariant = {
  id: string;
  name: string;
  stock: number | null;
  available: boolean;
  baseMinor: number;
  priceMinor: number;
  favoriteMinor: number | null;
  expectedMinor: number;
  reason: "sale" | "favorite" | null;
};
export type FavoriteProductItem = {
  productId: string;
  name: string;
  image: CatalogImage | null;
  variants: FavoriteVariant[];
};
export type FavoriteProductPage = {
  items: FavoriteProductItem[];
  next: string | null;
  currency: string;
};
export const favoriteChoiceInput = z.strictObject({
  action: z.enum(["choose", "renew"]),
  productId: id,
  variantId: id,
  programRevision: revision,
  choiceRevision: revision,
  priceRevision: z.string().min(1).max(700),
  calendarRevision: z.string().min(1).max(700),
});
export type FavoriteChoiceInput = z.infer<typeof favoriteChoiceInput>;
export type FavoriteConfirmation = {
  program: FavoriteProductTerms;
  product: FavoriteProductItem;
  currency: string;
  input: FavoriteChoiceInput;
  assignment: FavoriteAssignment;
  current: FavoriteAssignmentView | null;
  future: FavoriteAssignmentView | null;
  participation: FavoriteParticipation | null;
  reason: FavoriteChoiceReason;
  refreshAt: number | null;
  changeAllowedAt: number | null;
  canConfirm: boolean;
  canRenew: boolean;
};
export const favoriteResultInput = z.strictObject({ key: z.string().regex(/^[\x21-\x7e]{1,128}$/u) });

export const favoriteExampleInput = z.strictObject({
  terms: favoriteProductTerms,
  productId: id.nullable(),
  selected: z.boolean(),
  participates: z.boolean(),
  lines: z
    .array(z.strictObject({ variantId: id, quantity: z.number().int().min(1).max(999) }))
    .max(50)
    .refine((lines) => new Set(lines.map((line) => line.variantId)).size === lines.length),
  code: z.string().max(120).optional(),
  personalRateBps: z.number().int().min(1).max(10000).optional(),
  receiving: z.enum(["pickup", "delivery"]).optional(),
  cashback: z
    .strictObject({
      balanceMinor: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
      spend: z.boolean(),
      withoutDiscounts: z.boolean().optional(),
      amountMinor: z.number().int().nonnegative().nullable(),
    })
    .optional(),
});
