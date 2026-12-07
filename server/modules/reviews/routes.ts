import { zValidator } from "@hono/zod-validator";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import {
  buyerReviewCommand,
  type ReviewOutcome,
  reviewPageInput,
  reviewResultInput,
  sellerReviewCommand,
} from "../../../src/shared/contracts/reviews";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, authCommand, validationFailure } from "../../auth/request";
import { readSeller } from "../../auth/roles";
import { digest } from "../../middleware/idempotency";
import { executeCommand, readCommandResult } from "../../shop/commands";
import type { ShopEnv } from "../../shop/env";
import { readCustomer } from "../auth/service";
import { ownReviews, privateReview, publicReviews, readReviewSettings, reviewPage } from "./read";
import { productReviews } from "./schema";
import { writeBuyerReview, writeSellerReview } from "./write";

const scope = (side: string, actor: string) => `reviews:${side}:${actor}`;
const orderInput = z.object({ order: z.coerce.number().int().positive() });
async function customer(env: ShopEnv["Bindings"], req: Request) {
  const actor = await readCustomer(env.db, req, env.shop.id);
  if (!actor) throw new ApiError("UNAUTHORIZED", "Войдите в магазин");
  return actor.subject;
}
export const reviewsPublicRoutes = new Hono<ShopEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    await next();
  })
  .get("/:product", zValidator("query", reviewPageInput, validationFailure), (c) =>
    c.json(publicReviews(c.env, c.req.param("product"), c.req.valid("query"))),
  );
type PrivateEnv = ShopEnv & { Variables: ShopEnv["Variables"] & { actor: string } };
function privateRoutes(side: "buyer" | "seller") {
  return new Hono<PrivateEnv>().use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    if (side === "buyer") c.set("actor", await customer(c.env, c.req.raw));
    else {
      const actor = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
      if (actor.role !== "owner" && !actor.permissions.includes("products"))
        throw new ApiError("FORBIDDEN", "Нет доступа к отзывам");
      c.set("actor", actor.accountId);
    }
    await next();
  });
}
// The timestamped key cannot execute again after command retention, even when the receipt was cleaned.
function commandAge(key: string) {
  const match = /^r143\.(\d+)\.[a-zA-Z0-9-]+$/.exec(key),
    time = Number(match?.[1]);
  if (!match || !Number.isSafeInteger(time) || time > Date.now() + 60_000)
    throw new ApiError("VALIDATION", "Некорректный ключ операции");
  if (Date.now() - time >= 86_400_000) throw new ApiError("OPERATION_EXPIRED", "Проверьте актуальное состояние");
}
export const reviewsBuyerRoutes = privateRoutes("buyer")
  .get("/", zValidator("query", orderInput, validationFailure), (c) =>
    c.json(ownReviews(c.env, c.get("actor"), c.req.valid("query").order)),
  )
  .post("/", authBodyLimit, authCommand, zValidator("json", buyerReviewCommand, validationFailure), (c) => {
    commandAge(c.req.header("Idempotency-Key") ?? "");
    const result = executeCommand(c.env.storage, c.env.db, scope("buyer", c.get("actor")), c.get("command"), () => ({
      status: 200,
      body: writeBuyerReview(c.env, c.get("actor"), c.req.valid("json")),
    }));
    const input = c.req.valid("json");
    return c.json({
      outcome: result.body,
      current: input.action === "save" ? ownReviews(c.env, c.get("actor"), input.order) : null,
    });
  })
  .post("/result", authBodyLimit, zValidator("json", reviewResultInput, validationFailure), async (c) => {
    const input = c.req.valid("json"),
      result = readCommandResult<ReviewOutcome>(c.env.db, scope("buyer", c.get("actor")), await digest(input.key));
    return c.json({
      outcome: result?.body ?? null,
      current: input.order ? ownReviews(c.env, c.get("actor"), input.order) : null,
    });
  });
export const reviewsSellerRoutes = privateRoutes("seller")
  .get("/settings", (c) => c.json(readReviewSettings(c.env)))
  .get("/", zValidator("query", reviewPageInput, validationFailure), (c) =>
    c.json(reviewPage(c.env, c.req.valid("query"))),
  )
  .get("/:id", (c) => {
    const row = c.env.db
      .select()
      .from(productReviews)
      .where(eq(productReviews.id, c.req.param("id")))
      .get();
    if (!row) throw new ApiError("NOT_FOUND", "Отзыв удалён");
    return c.json(privateReview(c.env, row));
  })
  .post("/", authBodyLimit, authCommand, zValidator("json", sellerReviewCommand, validationFailure), (c) => {
    commandAge(c.req.header("Idempotency-Key") ?? "");
    const { body } = executeCommand(c.env.storage, c.env.db, scope("seller", c.get("actor")), c.get("command"), () => ({
      status: 200,
      body: writeSellerReview(c.env, c.get("actor"), c.req.valid("json")),
    }));
    const settings = readReviewSettings(c.env);
    const row = body.id
      ? c.env.db.select().from(productReviews).where(eq(productReviews.id, body.id)).get()
      : undefined;
    return c.json({ outcome: body, settings, current: row ? privateReview(c.env, row, settings) : null });
  })
  .post("/result", authBodyLimit, zValidator("json", reviewResultInput, validationFailure), async (c) => {
    const { key } = c.req.valid("json"),
      result = readCommandResult<ReviewOutcome>(c.env.db, scope("seller", c.get("actor")), await digest(key));
    return c.json({ outcome: result?.body ?? null });
  });
