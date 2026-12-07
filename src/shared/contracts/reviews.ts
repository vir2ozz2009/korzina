import { z } from "zod";
export const reviewId = z.string().min(1).max(120);
export const reviewSettings = z.object({
  enabled: z.boolean(),
  comments: z.boolean(),
  version: z.number().int().nonnegative(),
});
export type ReviewSettings = z.infer<typeof reviewSettings>;
export const ratingContract = z.discriminatedUnion("enabled", [
  z.object({ enabled: z.literal(false) }),
  z.object({ enabled: z.literal(true), count: z.number().int().nonnegative(), average: z.number().nullable() }),
]);
export type Rating = z.infer<typeof ratingContract>;
export const codePoints = (s: string) => Array.from(s).length;
const comment = z
  .string()
  .refine((s) => codePoints(s.trim()) <= 2000, "Не больше 2000 символов")
  .transform((s) => s.trim());
const reply = z
  .string()
  .trim()
  .min(1)
  .refine((s) => codePoints(s) <= 1000, "Не больше 1000 символов");
const version = z.number().int().nonnegative();
export const buyerReviewCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("save"),
    order: z.number().int().positive(),
    line: reviewId,
    stars: z.number().int().min(1).max(5),
    comment,
    expectedVersion: version.nullable(),
  }),
  z.strictObject({ action: z.literal("delete"), id: reviewId, expectedVersion: version }),
]);
export type BuyerReviewCommand = z.infer<typeof buyerReviewCommand>;
export const sellerReviewCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("settings"),
    enabled: z.boolean(),
    comments: z.boolean(),
    expectedVersion: version,
  }),
  z.strictObject({ action: z.literal("visibility"), id: reviewId, hidden: z.boolean(), expectedVersion: version }),
  z.strictObject({ action: z.literal("reply"), id: reviewId, reply: reply.nullable(), expectedVersion: version }),
]);
export type SellerReviewCommand = z.infer<typeof sellerReviewCommand>;
export const reviewPageInput = z.object({
  cursor: z.string().max(2000).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().max(120).default(""),
  product: reviewId.optional(),
  filter: z.enum(["all", "visible", "hidden"]).default("all"),
});
export type ReviewPageInput = z.infer<typeof reviewPageInput>;
export type PublicReview = {
  id: string;
  stars: number;
  pack: string;
  buyerUpdatedAt: number;
  comment: string;
  reply: string | null;
};
export type PrivateReview = PublicReview & {
  productId: string;
  name: string;
  hidden: boolean;
  version: number;
  publicationStatus: string;
};
export type ReviewPage<T> = { items: T[]; nextCursor: string | null };
export type OwnReviews = { settings: ReviewSettings; items: PrivateReview[]; eligible: boolean };
export type PublicReviews = ReviewPage<PublicReview> & { rating: Rating; hasComments: boolean };
export type ReviewOutcome = { id: string | null; productId: string | null; action: string };
export const reviewResultInput = z.object({
  key: z.string().max(128),
  order: z.number().int().positive().optional(),
  id: reviewId.optional(),
});
export const reviewStatus = (settings: ReviewSettings, comment: string, hidden: boolean) =>
  !settings.enabled
    ? "Отзывы выключены магазином"
    : !comment
      ? "Оценка учтена"
      : !settings.comments || hidden
        ? "Комментарий увидит только магазин"
        : "Комментарий опубликован";
export const ratingNumber = (n: number) => n.toFixed(1).replace(".", ",");
export function ratingLabel(rating: Rating) {
  if (!rating.enabled) return "";
  const n = rating.count,
    ending =
      n % 100 >= 11 && n % 100 <= 14
        ? "оценок"
        : n % 10 === 1
          ? "оценка"
          : n % 10 >= 2 && n % 10 <= 4
            ? "оценки"
            : "оценок";
  return n && rating.average !== null ? `${ratingNumber(rating.average)} · ${n} ${ending}` : "Пока нет оценок";
}
