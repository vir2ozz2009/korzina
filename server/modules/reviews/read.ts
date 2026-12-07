import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import type { PrivateReview, Rating, ReviewPageInput } from "../../../src/shared/contracts/reviews";
import { ApiError } from "../../../src/shared/errors";
import { reviewStatus } from "../../../src/shared/reviews";
import type { ShopEnv } from "../../shop/env";
import { buyerOrderRow, unpackOrder } from "../checkout/buyer-orders";
import { reviewState, productReviews as reviews, reviewTotals } from "./schema";

type Env = ShopEnv["Bindings"];
export function readReviewSettings(env: Env) {
  const row = env.db.select().from(reviewState).where(eq(reviewState.id, 1)).get();
  if (!row) throw new Error("Missing review state");
  const { enabled, comments, version } = row;
  return { enabled, comments, version };
}
export const reviewNameKey = (s: string) => s.toLocaleLowerCase("ru").replaceAll("ё", "е");
export function privateReview(
  env: Env,
  row: typeof reviews.$inferSelect,
  settings = readReviewSettings(env),
): PrivateReview {
  return {
    id: row.id,
    productId: row.productId,
    name: row.name,
    pack: row.pack,
    stars: row.stars,
    comment: row.comment,
    hidden: row.hidden,
    reply: row.reply,
    buyerUpdatedAt: row.buyerUpdatedAt,
    version: row.version,
    publicationStatus: reviewStatus(settings, row.comment, row.hidden),
  };
}
export function ownReviews(env: Env, customer: string, order: number) {
  const row = buyerOrderRow(env.storage, customer, order);
  const products = [...new Set(unpackOrder(row).lines.map((l) => l.productId))];
  const items = env.db
    .select()
    .from(reviews)
    .where(
      and(
        eq(reviews.customer, customer),
        sql`${reviews.productId} IN (SELECT value FROM json_each(${JSON.stringify(products)}))`,
      ),
    )
    .all();
  const settings = readReviewSettings(env);
  return {
    settings,
    eligible: row.status === "completed",
    items: items.map((r) => privateReview(env, r, settings)),
  };
}
const publicProductSql = `p.published=1 AND p.visible=1 AND p.has_catalog_offer=1 AND
 ((SELECT hide_out_of_stock FROM catalog_state WHERE id=1)=0 OR p.available_price IS NOT NULL)`;
function assertReviewProduct(env: Env, id: string) {
  if (!env.storage.sql.exec(`SELECT 1 FROM products p WHERE p.id=? AND ${publicProductSql}`, id).toArray().length)
    throw new ApiError("NOT_FOUND", "Товар больше недоступен");
}
export function ratingFrom(enabled: boolean, count: number, sum: number): Rating {
  return enabled
    ? { enabled: true, count, average: count ? Math.floor((sum * 10) / count + 0.5) / 10 : null }
    : { enabled: false };
}
function readRating(env: Env, product: string) {
  const settings = readReviewSettings(env);
  if (!settings.enabled) return { enabled: false } as const;
  const totals = env.db.select().from(reviewTotals).where(eq(reviewTotals.productId, product)).get();
  return ratingFrom(true, totals?.count ?? 0, totals?.sum ?? 0);
}
function pageCursor(input: ReviewPageInput, scope: string) {
  if (!input.cursor) return undefined;
  try {
    const v = JSON.parse(decodeURIComponent(atob(input.cursor)));
    if (v.scope === scope && Number.isSafeInteger(v.time) && typeof v.id === "string")
      return v as { time: number; id: string };
  } catch {}
  throw new ApiError("VALIDATION", "Страница отзывов недоступна");
}
export function reviewPage(env: Env, input: ReviewPageInput, publicProduct?: string) {
  const settings = readReviewSettings(env);
  const scope = JSON.stringify([publicProduct ?? "seller", input.search, input.product, input.filter]);
  const cursor = pageCursor(input, scope);
  const conditions = [];
  if (publicProduct) {
    conditions.push(eq(reviews.productId, publicProduct), eq(reviews.hidden, false), sql`${reviews.comment}<>''`);
    if (!settings.enabled || !settings.comments) return { items: [], nextCursor: null };
  } else {
    if (input.product) conditions.push(eq(reviews.productId, input.product));
    if (input.search.trim()) conditions.push(sql`instr(${reviews.nameKey},${reviewNameKey(input.search.trim())})>0`);
    if (settings.enabled && settings.comments && input.filter !== "all")
      conditions.push(eq(reviews.hidden, input.filter === "hidden"), sql`${reviews.comment}<>''`);
  }
  if (cursor)
    conditions.push(
      or(
        lt(reviews.buyerUpdatedAt, cursor.time),
        and(eq(reviews.buyerUpdatedAt, cursor.time), lt(reviews.id, cursor.id)),
      ),
    );
  const rows = env.db
    .select()
    .from(reviews)
    .where(and(...conditions))
    .orderBy(desc(reviews.buyerUpdatedAt), desc(reviews.id))
    .limit(input.limit + 1)
    .all();
  const items = rows.slice(0, input.limit),
    last = items.at(-1);
  return {
    items: items.map((r) => privateReview(env, r, settings)),
    nextCursor:
      rows.length > input.limit && last
        ? btoa(encodeURIComponent(JSON.stringify({ scope, time: last.buyerUpdatedAt, id: last.id })))
        : null,
  };
}
export function publicReviews(env: Env, product: string, input: ReviewPageInput) {
  assertReviewProduct(env, product);
  const page = reviewPage(env, input, product);
  const settings = readReviewSettings(env);
  const hasComments =
    settings.enabled &&
    settings.comments &&
    !!env.db
      .select({ id: reviews.id })
      .from(reviews)
      .where(and(eq(reviews.productId, product), eq(reviews.hidden, false), sql`${reviews.comment}<>''`))
      .limit(1)
      .get();
  return {
    rating: readRating(env, product),
    hasComments,
    ...page,
    items: page.items.map(({ id, stars, pack, buyerUpdatedAt, comment, reply }) => ({
      id,
      stars,
      pack,
      buyerUpdatedAt,
      comment,
      reply,
    })),
  };
}
