import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { emptyInput } from "../../../src/shared/contracts/auth";
import type { TopupGoal } from "../../../src/shared/contracts/cart-topup";
import { topupReadInput } from "../../../src/shared/contracts/cart-topup";
import { checkoutInput, receiptQuoteInput, shopContactsInput } from "../../../src/shared/contracts/checkout";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, authCommand, validationFailure } from "../../auth/request";
import type { ShopEnv } from "../../shop/env";
import { readCustomer } from "../auth/service";
import { presentOrderPhotos } from "../catalog/current-photos";
import { readPricingCustomer } from "../favorite-product/cart-context";
import { bindReceipt, placeOrder, readOrder } from "./order";
import { createQuote } from "./quote";
import { purchaseSummary } from "./summary";
import { readTopup } from "./topup";

async function authenticated(env: ShopEnv["Bindings"], request: Request, pricing = false) {
  const actor = pricing ? await readPricingCustomer(env, request) : await readCustomer(env.db, request, env.shop.id);
  if (!actor) throw new ApiError("UNAUTHORIZED", "Сначала войдите в магазин");
  return actor;
}

export const purchaseRoutes = new Hono<ShopEnv>()
  .get(
    "/checkout/summary",
    zValidator("query", z.object({ topup: z.literal("1").optional() }), validationFailure),
    async (c) => {
      const actor = await readPricingCustomer(c.env, c.req.raw);
      c.header("Cache-Control", "private, no-store");
      let topup: TopupGoal | null = null;
      const include = c.req.valid("query").topup === "1";
      const summary = purchaseSummary(
        c.env,
        actor?.subject ?? "",
        include
          ? (_cart, _pricing, goal) => {
              topup = goal;
            }
          : undefined,
      );
      return c.json({ ...summary, ...(include && { topup: topup as TopupGoal | null }) });
    },
  )
  .get("/checkout/topup", zValidator("query", topupReadInput, validationFailure), async (c) => {
    c.header("Cache-Control", "private, no-store");
    const actor = await readPricingCustomer(c.env, c.req.raw);
    return c.json(readTopup(c.env, actor?.subject ?? "", c.req.valid("query")));
  })
  .get("/checkout/support", (c) => {
    const row = c.env.storage.sql
      .exec<{ value: string }>("SELECT value FROM settings WHERE key='shop_contacts'")
      .toArray()[0];
    return c.json(row ? shopContactsInput.parse(JSON.parse(row.value)) : []);
  })
  .post("/quote", authBodyLimit, authCommand, zValidator("json", emptyInput, validationFailure), async (c) => {
    const actor = await authenticated(c.env, c.req.raw, true);
    return c.json(createQuote(c.env, actor.subject, actor.kind));
  })
  .post("/checkout", authBodyLimit, authCommand, zValidator("json", checkoutInput, validationFailure), async (c) => {
    const actor = await authenticated(c.env, c.req.raw, true);
    const result = placeOrder(c.env, actor, c.req.valid("json"), c.get("command"));
    return c.json(result.body, 201);
  })
  .post(
    "/checkout/receipt",
    authBodyLimit,
    authCommand,
    zValidator("json", receiptQuoteInput, validationFailure),
    async (c) => {
      const actor = await authenticated(c.env, c.req.raw);
      const { proofMediaId, quoteRevision } = c.req.valid("json");
      bindReceipt(c.env.storage, actor.subject, proofMediaId, quoteRevision);
      return c.json({ ok: true });
    },
  )
  .get("/checkout/orders/:number", async (c) => {
    const actor = await authenticated(c.env, c.req.raw);
    const number = Number(c.req.param("number"));
    if (!Number.isSafeInteger(number) || number <= 0) throw new ApiError("NOT_FOUND", "Заказ недоступен");
    return c.json(presentOrderPhotos(c.env, readOrder(c.env.storage, actor.subject, number)));
  });
