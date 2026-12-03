import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { referralAccept, referralCommand } from "../../../src/shared/contracts/referrals";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, authCommand, validationFailure } from "../../auth/request";
import { readSeller, type Seller } from "../../auth/roles";
import { digest } from "../../middleware/idempotency";
import { managedBot } from "../../platform/admin/shop-bot";
import { executeCommand, readCommandResult } from "../../shop/commands";
import type { ShopEnv } from "../../shop/env";
import { readCustomer } from "../auth/service";
import { acceptReferral, referralLink } from "./accept";
import { referralHistory, referralSummary } from "./history";
import { invitationPreview } from "./preview";
import { readReferralProgram, writeReferralProgram } from "./program";

const page = z.object({ cursor: z.string().max(2000).optional() });
const sellerQuery = page.extend({ store: z.string().regex(/^[a-z0-9-]{1,63}$/u) });
const resultInput = z.strictObject({ key: z.string().min(1).max(200) });
async function context(env: ShopEnv["Bindings"]) {
  const bot = await managedBot(env.platform, env.shop.id);
  const currency = env.storage.sql
    .exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1")
    .one().currency;
  return { currency, promotions: env.features.promotions, telegram: !!(bot?.token && bot.telegramId) };
}
async function customer(env: ShopEnv["Bindings"], request: Request) {
  const actor = await readCustomer(env.db, request, env.shop.id);
  if (actor?.kind !== "telegram") throw new ApiError("UNAUTHORIZED", "Войдите через Telegram");
  return actor.subject;
}
export const referralBuyerRoutes = new Hono<ShopEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    await next();
  })
  .get("/terms/:token", zValidator("param", z.object({ token: z.uuid() }), validationFailure), async (c) => {
    const token = c.req.valid("param").token;
    const viewer = await readCustomer(c.env.db, c.req.raw, c.env.shop.id).catch((error) => {
      if (error instanceof ApiError && error.code === "UNAUTHORIZED") return undefined;
      throw error;
    });
    const preview = invitationPreview(c.env.storage, token, viewer?.kind === "telegram" ? viewer.subject : undefined);
    const info = await context(c.env),
      program = readReferralProgram(c.env.storage);
    return c.json({ ...info, program, ...preview, available: info.promotions && info.telegram && program.active });
  })
  .get("/", zValidator("query", page, validationFailure), async (c) => {
    const actor = await customer(c.env, c.req.raw),
      info = await context(c.env),
      program = readReferralProgram(c.env.storage);
    const token = info.promotions && info.telegram && program.active ? referralLink(c.env.storage, actor) : null;
    return c.json({
      ...info,
      program,
      token,
      ...referralHistory(c.env.storage, actor, c.req.valid("query").cursor),
    });
  })
  .post("/accept", authBodyLimit, authCommand, zValidator("json", referralAccept, validationFailure), async (c) => {
    const actor = await customer(c.env, c.req.raw),
      info = await context(c.env),
      input = c.req.valid("json");
    const result = executeCommand(c.env.storage, c.env.db, `referral-accept:${actor}`, c.get("command"), () => ({
      status: 200,
      body: acceptReferral(c.env.storage, actor, input.token, input.expectedVersion, info.promotions && info.telegram),
    }));
    c.env.changes.pricingCustomer = actor;
    return c.json(result.body);
  })
  .post("/result", authBodyLimit, zValidator("json", resultInput, validationFailure), async (c) => {
    const actor = await customer(c.env, c.req.raw),
      key = await digest(c.req.valid("json").key);
    return c.json({
      result:
        readCommandResult<{ id: string; discountMinor: number }>(c.env.db, `referral-accept:${actor}`, key)?.body ??
        null,
    });
  });
type SellerEnv = ShopEnv & { Variables: ShopEnv["Variables"] & { referralSeller: Seller } };
export const referralSellerRoutes = new Hono<SellerEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    const actor = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (actor.role !== "owner" && actor.teamRole !== "manager") throw new ApiError("FORBIDDEN", "Нет доступа");
    c.set("referralSeller", actor);
    await next();
  })
  .get("/", zValidator("query", sellerQuery, validationFailure), async (c) => {
    const actor = c.get("referralSeller");
    return c.json({
      ...(await context(c.env)),
      program: readReferralProgram(c.env.storage),
      summary: referralSummary(c.env.storage, actor.role === "owner" || actor.permissions.includes("payments")),
      ...referralHistory(c.env.storage, null, c.req.valid("query").cursor, actor),
    });
  })
  .post(
    "/",
    zValidator("query", sellerQuery, validationFailure),
    authBodyLimit,
    authCommand,
    zValidator("json", referralCommand, validationFailure),
    async (c) => {
      const actor = c.get("referralSeller"),
        info = await context(c.env);
      if (c.req.valid("json").action !== "pause" && (!info.promotions || !info.telegram))
        throw new ApiError("FEATURE_DISABLED", !info.promotions ? "Подключите акции" : "Подключите Telegram магазина");
      const result = executeCommand(
        c.env.storage,
        c.env.db,
        `referral-program:${actor.accountId}`,
        c.get("command"),
        () => ({ status: 200, body: writeReferralProgram(c.env.storage, c.req.valid("json"), actor.accountId) }),
      );
      c.env.changes.settings();
      c.env.changes.pricingCustomer = null;
      return c.json(result.body);
    },
  )
  .post(
    "/result",
    zValidator("query", sellerQuery, validationFailure),
    authBodyLimit,
    zValidator("json", resultInput, validationFailure),
    async (c) => {
      const actor = c.get("referralSeller"),
        key = await digest(c.req.valid("json").key);
      return c.json({
        result:
          readCommandResult<ReturnType<typeof readReferralProgram>>(
            c.env.db,
            `referral-program:${actor.accountId}`,
            key,
          )?.body ?? null,
      });
    },
  );
