import { Hono } from "hono";
import { ApiError } from "../../../src/shared/errors";
import { requireFeature } from "../../middleware/feature";
import type { ShopEnv } from "../../shop/env";
import { readCustomer } from "../auth/service";
import { cashbackHistory, readCashbackAccount } from "./ledger";
import { pendingCashback } from "./pending";
import { readProgram } from "./program";

export const cashbackBuyerRoutes = new Hono<ShopEnv>()
  .use("*", requireFeature("cashback"))
  .get("/", async (c) => {
    c.header("Cache-Control", "private, no-store");
    const actor = await readCustomer(c.env.db, c.req.raw, c.env.shop.id);
    if (actor?.kind !== "telegram") throw new ApiError("UNAUTHORIZED", "Войдите через Telegram");
    const currency = c.env.storage.sql
      .exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1")
      .one().currency;
    return c.json({
      account: readCashbackAccount(c.env.storage, actor.subject, currency),
      program: { ...readProgram(c.env.storage), draft: null },
      ...cashbackHistory(c.env.storage, actor.subject, c.req.query("cursor")),
    });
  })
  .get("/pending", async (c) => {
    c.header("Cache-Control", "private, no-store");
    const actor = await readCustomer(c.env.db, c.req.raw, c.env.shop.id);
    if (actor?.kind !== "telegram") throw new ApiError("UNAUTHORIZED", "Войдите через Telegram");
    return c.json(pendingCashback(c.env.storage, actor.subject, c.req.query("cursor")));
  });
