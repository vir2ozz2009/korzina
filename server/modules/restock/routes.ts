import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { restockQuery, restockSelect } from "../../../src/shared/contracts/made-to-order";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, authCommand, validationFailure } from "../../auth/request";
import { staffBot } from "../../platform/team/bot";
import type { ShopEnv } from "../../shop/env";
import { readCustomer } from "../auth/service";
import { restockStates, selectRestock } from "./service";
export const restockRoutes = new Hono<ShopEnv>()
  .get("/", zValidator("query", restockQuery, validationFailure), async (c) => {
    c.header("Cache-Control", "private, no-store");
    const session = await readCustomer(c.env.db, c.req.raw, c.env.shop.id);
    const ids = [...new Set(c.req.valid("query").ids.split(",").filter(Boolean))];
    if (ids.length > 100) throw new ApiError("VALIDATION", "Слишком много фасовок");
    const bot = session?.kind === "telegram" ? await staffBot(c.env.platform, c.env.shop.id) : undefined;
    const telegramAvailable =
      !!bot &&
      !!c.env.storage.sql
        .exec(
          "SELECT 1 FROM notification_channels WHERE bot=? AND customer=? AND available=1",
          bot.id,
          session?.subject ?? "",
        )
        .toArray().length;
    return c.json({
      items: restockStates(c.env.storage, session?.subject ?? "", ids),
      telegramAvailable,
      kind: session?.kind ?? "guest",
    });
  })
  .post("/", authBodyLimit, authCommand, zValidator("json", restockSelect, validationFailure), async (c) => {
    const session = await readCustomer(c.env.db, c.req.raw, c.env.shop.id);
    if (!session) throw new ApiError("UNAUTHORIZED", "Нужна сессия покупателя");
    return c.json(selectRestock(c.env, session.subject, c.req.valid("json"), c.get("command")));
  });
