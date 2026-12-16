import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { applicationClose, applicationCreate, applicationOffer } from "../../../src/shared/contracts/made-to-order";
import { chatHistoryInput, chatReadInput, chatSendInput } from "../../../src/shared/contracts/order-chat";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, authCommand, validationFailure } from "../../auth/request";
import { readSeller } from "../../auth/roles";
import type { ShopEnv } from "../../shop/env";
import { currentProductPhotos } from "../catalog/current-photos";
import { mediaPrefix } from "../media/objects";
import { type ChatActor, chatBuyer, chatSeller } from "../order-chat/access";
import { application } from "./access";
import { applicationHistory, applications, readApplicationThrough } from "./read";
import { closeApplication, createApplication, offerApplication, sendApplication } from "./write";

type ChatEnv = ShopEnv & { Variables: ShopEnv["Variables"] & { actor: ChatActor } };
const params = zValidator("param", z.object({ id: z.string().min(1).max(120) }), validationFailure);
function routes(authenticate: (env: ShopEnv["Bindings"], request: Request) => Promise<ChatActor>) {
  return new Hono<ChatEnv>()
    .use("*", async (c, next) => {
      c.header("Cache-Control", "private, no-store");
      c.set("actor", await authenticate(c.env, c.req.raw));
      await next();
    })
    .get(
      "/",
      zValidator(
        "query",
        z.object({
          cursor: z.string().max(400).optional(),
          open: z.enum(["1"]).optional(),
          product: z.string().max(120).optional(),
          filter: z.enum(["all", "waiting"]).optional(),
        }),
        validationFailure,
      ),
      (c) => {
        const q = c.req.valid("query");
        const result = applications(
          c.env.storage,
          c.get("actor"),
          q.cursor,
          q.product,
          q.filter === "waiting",
          q.open === "1",
        );
        return c.json({ ...result, items: currentProductPhotos(c.env, result.items) });
      },
    )
    .post("/", authBodyLimit, authCommand, zValidator("json", applicationCreate, validationFailure), (c) =>
      c.json(createApplication(c.env, c.get("actor"), c.req.valid("json"), c.get("command"))),
    )
    .get("/:id", params, zValidator("query", chatHistoryInput, validationFailure), (c) =>
      c.json(applicationHistory(c.env, c.get("actor"), c.req.valid("param").id, c.req.valid("query").before)),
    )
    .post("/:id", authBodyLimit, authCommand, params, zValidator("json", chatSendInput, validationFailure), (c) =>
      c.json(sendApplication(c.env, c.get("actor"), c.req.valid("param").id, c.req.valid("json"), c.get("command"))),
    )
    .post(
      "/:id/offer",
      authBodyLimit,
      authCommand,
      params,
      zValidator("json", applicationOffer, validationFailure),
      (c) =>
        c.json(offerApplication(c.env, c.get("actor"), c.req.valid("param").id, c.req.valid("json"), c.get("command"))),
    )
    .post(
      "/:id/close",
      authBodyLimit,
      authCommand,
      params,
      zValidator("json", applicationClose, validationFailure),
      (c) =>
        c.json(
          closeApplication(
            c.env,
            c.get("actor"),
            c.req.valid("param").id,
            c.req.valid("json").expectedRevision,
            c.get("command"),
          ),
        ),
    )
    .post("/:id/read", authBodyLimit, authCommand, params, zValidator("json", chatReadInput, validationFailure), (c) =>
      c.json(
        readApplicationThrough(c.env.storage, c.get("actor"), c.req.valid("param").id, c.req.valid("json").through),
      ),
    )
    .get(
      "/:id/photos/:media",
      zValidator("param", z.object({ id: z.string().max(120), media: z.uuid() }), validationFailure),
      async (c) => {
        const { id, media } = c.req.valid("param");
        application(c.env.storage, c.get("actor"), id);
        if (
          !c.env.storage.sql
            .exec(
              `SELECT 1 FROM application_events e JOIN media m ON m.id=json_extract(e.details,'$.mediaId')
       WHERE e.application_id=? AND m.id=? AND m.status='attached' AND m.ready=1`,
              id,
              media,
            )
            .toArray().length
        )
          throw new ApiError("NOT_FOUND", "Фото недоступно");
        const file = await c.env.media.MEDIA.get(`${mediaPrefix(c.env.shop.id, media)}original.webp`);
        if (!file) throw new ApiError("NOT_FOUND", "Фото недоступно");
        c.header("Content-Type", "image/webp");
        c.header("X-Content-Type-Options", "nosniff");
        return c.body(file.body);
      },
    );
}
export const buyerApplicationRoutes = routes(chatBuyer);
export const sellerApplicationRoutes = routes(async (env, req) =>
  chatSeller(await readSeller(req, env.platform, env.shop.id)),
);
