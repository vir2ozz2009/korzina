import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import {
  regularCartInput,
  regularPeriodInput,
  regularProgramInput,
} from "../../../src/shared/contracts/regular-orders";
import { defaultShopTimeZone } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, authCommand, validationFailure } from "../../auth/request";
import { readSeller, type Seller } from "../../auth/roles";
import { digest } from "../../middleware/idempotency";
import { managedBot } from "../../platform/admin/shop-bot";
import { executeCommand, readCommandResult } from "../../shop/commands";
import type { ShopEnv } from "../../shop/env";
import { readCustomer } from "../auth/service";
import { sellerOrders } from "../seller-orders/list";
import { regularForecast } from "./forecast";
import { regularProgram, saveRegularProgram } from "./program";
import { changeRegularPeriod, disableRegular } from "./service";
import { regularState, selectRegular } from "./state";
import { prepareTrainingReminder } from "./training";

const empty = z.strictObject({});
const keyInput = z.strictObject({ key: z.string().min(1).max(200) });
async function botAvailable(env: ShopEnv["Bindings"]) {
  const bot = await managedBot(env.platform, env.shop.id);
  return !!(bot?.token && bot.telegramId);
}
async function buyer(env: ShopEnv["Bindings"], request: Request) {
  const actor = await readCustomer(env.db, request, env.shop.id);
  if (actor?.kind !== "telegram") throw new ApiError("UNAUTHORIZED", "Войдите через Telegram");
  return actor.subject;
}
export const regularBuyerRoutes = new Hono<ShopEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    await next();
  })
  .get("/", async (c) => {
    const actor = await readCustomer(c.env.db, c.req.raw, c.env.shop.id);
    return c.json(
      regularState(
        c.env.storage,
        actor?.kind === "telegram" ? actor.subject : null,
        actor?.kind === "telegram" && (await botAvailable(c.env)),
        c.env.features.promotions,
      ),
    );
  })
  .post("/cart", authBodyLimit, authCommand, zValidator("json", regularCartInput, validationFailure), async (c) => {
    const actor = await buyer(c.env, c.req.raw),
      telegram = await botAvailable(c.env);
    const result = executeCommand(c.env.storage, c.env.db, `regular-cart:${actor}`, c.get("command"), () => {
      selectRegular(c.env.storage, actor, c.req.valid("json"), telegram);
      return { status: 200, body: { ok: true } };
    });
    return c.json(result.body);
  })
  .post("/period", authBodyLimit, authCommand, zValidator("json", regularPeriodInput, validationFailure), async (c) => {
    const actor = await buyer(c.env, c.req.raw),
      input = c.req.valid("json");
    const result = executeCommand(c.env.storage, c.env.db, `regular-period:${actor}`, c.get("command"), () => {
      changeRegularPeriod(
        c.env.storage,
        actor,
        input.period,
        input.expectedVersion,
        c.env.timeZone ?? defaultShopTimeZone,
      );
      return { status: 200, body: { ok: true } };
    });
    c.env.changes.regular = true;
    return c.json(result.body);
  })
  .post("/disable", authBodyLimit, authCommand, zValidator("json", empty, validationFailure), async (c) => {
    const actor = await buyer(c.env, c.req.raw);
    const result = executeCommand(c.env.storage, c.env.db, `regular-disable:${actor}`, c.get("command"), () => ({
      status: 200,
      body: disableRegular(c.env.storage, actor),
    }));
    c.env.changes.regular = true;
    return c.json(result.body);
  })
  .post(
    "/result/:action",
    authBodyLimit,
    zValidator("param", z.object({ action: z.enum(["cart", "period", "disable"]) }), validationFailure),
    zValidator("json", keyInput, validationFailure),
    async (c) => {
      const actor = await buyer(c.env, c.req.raw);
      return c.json({
        result:
          readCommandResult(
            c.env.db,
            `regular-${c.req.valid("param").action}:${actor}`,
            await digest(c.req.valid("json").key),
          )?.body ?? null,
      });
    },
  );
type SellerEnv = ShopEnv & { Variables: ShopEnv["Variables"] & { regularSeller: Seller } };
const store = z.object({
  store: z.string().regex(/^[a-z0-9-]{1,63}$/u),
  cursor: z.string().max(500).optional(),
});
export const regularSellerRoutes = new Hono<SellerEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    const actor = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (actor.role !== "owner" && actor.teamRole !== "manager") throw new ApiError("FORBIDDEN", "Нет доступа");
    c.set("regularSeller", actor);
    await next();
  })
  .get("/", zValidator("query", store, validationFailure), async (c) =>
    c.json({
      program: regularProgram(c.env.storage),
      telegram: await botAvailable(c.env),
      promotions: c.env.features.promotions,
      count: c.env.storage.sql
        .exec<{ n: number }>("SELECT COUNT(*) AS n FROM regular_subscriptions WHERE enabled=1")
        .one().n,
    }),
  )
  .get("/forecast", zValidator("query", store, validationFailure), (c) =>
    c.json(
      regularProgram(c.env.storage).active
        ? regularForecast(c.env.storage, c.env.timeZone ?? defaultShopTimeZone, Date.now(), c.req.valid("query").cursor)
        : { rows: [], next: null },
    ),
  )
  .get("/orders", zValidator("query", store, validationFailure), (c) => {
    const actor = c.get("regularSeller");
    return c.json(
      sellerOrders(
        c.env.storage,
        { tab: "active", regular: "1" },
        c.env.timeZone ?? defaultShopTimeZone,
        actor.role === "owner" || actor.permissions.includes("payments"),
        5,
      ),
    );
  })
  .post(
    "/",
    zValidator("query", store, validationFailure),
    authBodyLimit,
    authCommand,
    zValidator("json", regularProgramInput, validationFailure),
    async (c) => {
      const input = c.req.valid("json"),
        actor = c.get("regularSeller");
      if (input.active && !(await botAvailable(c.env)))
        throw new ApiError("FEATURE_DISABLED", "Подключите Telegram магазина");
      const result = executeCommand(
        c.env.storage,
        c.env.db,
        `regular-program:${actor.accountId}`,
        c.get("command"),
        () => ({ status: 200, body: saveRegularProgram(c.env.storage, input) }),
      );
      c.env.changes.regular = true;
      c.env.changes.pricingCustomer = null;
      return c.json(result.body);
    },
  )
  .post(
    "/training",
    zValidator("query", store, validationFailure),
    authBodyLimit,
    authCommand,
    zValidator("json", empty, validationFailure),
    async (c) => {
      const result = await prepareTrainingReminder(c.env, c.get("regularSeller"), await botAvailable(c.env));
      c.env.changes.regular = true;
      return c.json(result);
    },
  )
  .post(
    "/result",
    zValidator("query", store, validationFailure),
    authBodyLimit,
    zValidator("json", keyInput, validationFailure),
    async (c) =>
      c.json({
        result:
          readCommandResult(
            c.env.db,
            `regular-program:${c.get("regularSeller").accountId}`,
            await digest(c.req.valid("json").key),
          )?.body ?? null,
      }),
  );
