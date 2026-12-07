import { and, eq } from "drizzle-orm";
import { orderLineKey } from "../../../src/shared/contracts/order-changes";
import type { BuyerReviewCommand, ReviewOutcome, SellerReviewCommand } from "../../../src/shared/contracts/reviews";
import { ApiError } from "../../../src/shared/errors";
import type { ShopEnv } from "../../shop/env";
import { buyerOrderRow, unpackOrder } from "../checkout/buyer-orders";
import { readReviewSettings, reviewNameKey } from "./read";
import { reviewState, productReviews as reviews } from "./schema";

type Env = ShopEnv["Bindings"];
function expected(actual: number | null, version: number | null) {
  if (actual !== version) throw new ApiError("VERSION_CONFLICT", "Отзыв изменился. Обновить");
}
export function writeBuyerReview(env: Env, customer: string, input: BuyerReviewCommand): ReviewOutcome {
  if (input.action === "delete") {
    const row = env.db
      .select()
      .from(reviews)
      .where(and(eq(reviews.id, input.id), eq(reviews.customer, customer)))
      .get();
    if (!row) throw new ApiError("NOT_FOUND", "Отзыв удалён");
    expected(row.version, input.expectedVersion);
    env.db.delete(reviews).where(eq(reviews.id, row.id)).run();
    return { id: row.id, productId: row.productId, action: input.action };
  }
  const order = buyerOrderRow(env.storage, customer, input.order);
  const line = unpackOrder(order).lines.find((l) => orderLineKey(l) === input.line && l.quantity > 0);
  if (order.status !== "completed" || !line)
    throw new ApiError("NOT_ELIGIBLE", "Оценить можно только полученный товар");
  if (!readReviewSettings(env).enabled) throw new ApiError("REVIEWS_DISABLED", "Отзывы выключены магазином");
  const row = env.db
    .select()
    .from(reviews)
    .where(and(eq(reviews.customer, customer), eq(reviews.productId, line.productId)))
    .get();
  expected(row?.version ?? null, input.expectedVersion);
  const now = Date.now(),
    id = row?.id ?? crypto.randomUUID();
  if (row) {
    if (row.stars !== input.stars || row.comment !== input.comment || row.pack !== line.unit) {
      env.db
        .update(reviews)
        .set({
          stars: input.stars,
          comment: input.comment,
          name: line.name,
          nameKey: reviewNameKey(line.name),
          pack: line.unit,
          orderNumber: input.order,
          line: input.line,
          buyerUpdatedAt: Math.max(now, row.buyerUpdatedAt + 1),
          version: row.version + 1,
          ...(row.comment !== input.comment ? { reply: null, replyActor: null } : {}),
        })
        .where(eq(reviews.id, id))
        .run();
    }
  } else
    env.db
      .insert(reviews)
      .values({
        id,
        customer,
        productId: line.productId,
        name: line.name,
        nameKey: reviewNameKey(line.name),
        pack: line.unit,
        orderNumber: input.order,
        line: input.line,
        stars: input.stars,
        comment: input.comment,
        createdAt: now,
        buyerUpdatedAt: now,
      })
      .run();
  return { id, productId: line.productId, action: input.action };
}
export function writeSellerReview(env: Env, actor: string, input: SellerReviewCommand): ReviewOutcome {
  if (input.action === "settings") {
    const settings = readReviewSettings(env);
    if (settings.version !== input.expectedVersion)
      throw new ApiError("VERSION_CONFLICT", "Настройки изменились. Обновить");
    if (settings.enabled !== input.enabled || settings.comments !== input.comments)
      env.db
        .update(reviewState)
        .set({ enabled: input.enabled, comments: input.comments, version: settings.version + 1 })
        .where(eq(reviewState.id, 1))
        .run();
    return { id: null, productId: null, action: input.action };
  }
  const row = env.db.select().from(reviews).where(eq(reviews.id, input.id)).get();
  if (!row) throw new ApiError("NOT_FOUND", "Отзыв удалён");
  expected(row.version, input.expectedVersion);
  if (!row.comment) throw new ApiError("VERSION_CONFLICT", "Отзыв изменился. Обновить");
  if (input.action === "visibility" && input.hidden !== row.hidden)
    env.db
      .update(reviews)
      .set({ hidden: input.hidden, version: row.version + 1 })
      .where(eq(reviews.id, row.id))
      .run();
  if (input.action === "reply" && input.reply !== row.reply)
    env.db
      .update(reviews)
      .set({ reply: input.reply, replyActor: input.reply ? actor : null, version: row.version + 1 })
      .where(eq(reviews.id, row.id))
      .run();
  return { id: row.id, productId: row.productId, action: input.action };
}
