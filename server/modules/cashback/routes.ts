import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, authCommand, validationFailure } from "../../auth/request";
import { readSeller } from "../../auth/roles";
import { requireFeature } from "../../middleware/feature";
import { executeCommand } from "../../shop/commands";
import type { ShopEnv } from "../../shop/env";
import { cashbackExample, cashbackExampleInput } from "./example";
import { programCommand, readProgram, writeProgram } from "./program";
import { cashbackStatistics, statisticsInput } from "./statistics";

type ProgramEnv = ShopEnv & { Variables: ShopEnv["Variables"] & { cashbackActor: string } };
export const cashbackSellerRoutes = new Hono<ProgramEnv>()
  .use("*", requireFeature("cashback"), async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (seller.role !== "owner" && seller.teamRole !== "manager") throw new ApiError("FORBIDDEN", "Нет доступа");
    c.set("cashbackActor", seller.accountId);
    await next();
  })
  .get("/", (c) => c.json(readProgram(c.env.storage)))
  .get("/statistics", zValidator("query", statisticsInput, validationFailure), (c) =>
    c.json(cashbackStatistics(c.env.storage, c.req.valid("query"), c.env.timeZone)),
  )
  .post("/example", authBodyLimit, zValidator("json", cashbackExampleInput, validationFailure), (c) =>
    c.json(cashbackExample(c.env, c.req.valid("json"))),
  )
  .post("/", authBodyLimit, authCommand, zValidator("json", programCommand, validationFailure), (c) => {
    const actor = c.get("cashbackActor");
    const result = executeCommand(c.env.storage, c.env.db, `cashback-program:${actor}`, c.get("command"), () => ({
      status: 200,
      body: writeProgram(c.env.storage, c.req.valid("json"), actor),
    }));
    return c.json(result.body);
  });
