import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import {
  historyInput,
  orderChangeInput,
  orderNumberInput,
  repeatOrderInput,
  replaceProofInput,
} from "../../../src/shared/contracts/buyer-order";
import {
  buyerCompositionEdits,
  buyerCompositionSave,
  compositionAnswer,
  timeChangeInput,
} from "../../../src/shared/contracts/order-changes";
import { submitRefundDetails } from "../../../src/shared/contracts/order-refund";
import { paymentOptionId } from "../../../src/shared/contracts/seller-payments";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, authCommand, validationFailure } from "../../auth/request";
import type { ShopEnv } from "../../shop/env";
import { readCustomer } from "../auth/service";
import { quoteBuyerComposition, saveBuyerComposition } from "../order-changes/buyer";
import { answerChanges } from "../order-changes/composition";
import { changeTime, timeAvailability } from "../order-changes/time";
import { chooseTopUp, topUpChoices } from "../order-changes/top-up";
import { buyerLiveTicket, upgradeBuyerOrders } from "../order-chat/live";
import { cancelBuyerOrder, replaceBuyerProof } from "./buyer-order-commands";
import { activeBuyerOrders, buyerOrder, buyerOrderRow, buyerOrdersPage } from "./buyer-orders";
import { refundImage, saveRefundDetails } from "./refund-details";
import { previewRepeatOrder, repeatBuyerOrder } from "./repeat-order";

const compositionBodyLimit = bodyLimit({
  maxSize: 65_536,
  onError: () => {
    throw new ApiError("PAYLOAD_TOO_LARGE", "Слишком большой запрос");
  },
});
const params = zValidator("param", z.object({ number: orderNumberInput }), validationFailure);
async function subject(env: ShopEnv["Bindings"], request: Request) {
  const actor = await readCustomer(env.db, request, env.shop.id);
  if (!actor) throw new ApiError("UNAUTHORIZED", "Войдите в магазин");
  return actor.subject;
}

export const buyerOrderRoutes = new Hono<ShopEnv>()
  .use("*", async (c, next) => {
    await next();
    if (c.res.status !== 101 && !c.res.headers.has("Cache-Control")) c.header("Cache-Control", "private, no-store");
  })
  .post("/live-ticket", (c) => buyerLiveTicket(c.env, c.req.raw).then((ticket) => c.json(ticket)))
  .get("/live", (c) => upgradeBuyerOrders(c.env, c.req.raw))
  .get("/active", (c) => activeBuyerOrders(c.env, c.req.raw))
  .get("/", zValidator("query", historyInput, validationFailure), async (c) => {
    const { tab, cursor } = c.req.valid("query");
    return c.json(buyerOrdersPage(c.env.storage, await subject(c.env, c.req.raw), tab, cursor, c.env));
  })
  .get("/:number", params, async (c) => {
    const row = buyerOrderRow(c.env.storage, await subject(c.env, c.req.raw), c.req.valid("param").number);
    return c.json(buyerOrder(row, c.env.storage, c.env));
  })
  .get("/:number/repeat", params, async (c) =>
    c.json(previewRepeatOrder(c.env, await subject(c.env, c.req.raw), c.req.valid("param").number)),
  )
  .get(
    "/:number/refund/:id",
    zValidator("param", z.object({ number: orderNumberInput, id: z.uuid() }), validationFailure),
    async (c) => {
      const { number, id } = c.req.valid("param");
      return refundImage(c.env, number, id, await subject(c.env, c.req.raw));
    },
  )
  .post(
    "/:number/refund",
    authBodyLimit,
    authCommand,
    params,
    zValidator("json", submitRefundDetails, validationFailure),
    async (c) =>
      c.json(
        saveRefundDetails(
          c.env,
          await subject(c.env, c.req.raw),
          c.req.valid("param").number,
          c.req.valid("json"),
          c.get("command"),
        ),
      ),
  )
  .post(
    "/:number/composition",
    authBodyLimit,
    authCommand,
    params,
    zValidator("json", compositionAnswer, validationFailure),
    async (c) =>
      c.json(
        answerChanges(
          c.env,
          await subject(c.env, c.req.raw),
          c.req.valid("param").number,
          c.req.valid("json"),
          c.get("command"),
        ),
      ),
  )
  .post(
    "/:number/edit/quote",
    compositionBodyLimit,
    params,
    zValidator("json", buyerCompositionEdits, validationFailure),
    async (c) =>
      c.json(
        quoteBuyerComposition(c.env, await subject(c.env, c.req.raw), c.req.valid("param").number, c.req.valid("json")),
      ),
  )
  .post(
    "/:number/edit",
    compositionBodyLimit,
    authCommand,
    params,
    zValidator("json", buyerCompositionSave, validationFailure),
    async (c) =>
      c.json(
        saveBuyerComposition(
          c.env,
          await subject(c.env, c.req.raw),
          c.req.valid("param").number,
          c.req.valid("json"),
          c.get("command"),
        ),
      ),
  )
  .get("/:number/time", params, async (c) =>
    c.json(
      timeAvailability(c.env, { side: "buyer", id: await subject(c.env, c.req.raw) }, c.req.valid("param").number),
    ),
  )
  .post(
    "/:number/time",
    authBodyLimit,
    authCommand,
    params,
    zValidator("json", timeChangeInput, validationFailure),
    async (c) =>
      c.json(
        changeTime(
          c.env,
          { side: "buyer", id: await subject(c.env, c.req.raw) },
          c.req.valid("param").number,
          c.req.valid("json"),
          c.get("command"),
        ),
      ),
  )
  .get("/:number/top-up", params, async (c) =>
    c.json(topUpChoices(c.env, await subject(c.env, c.req.raw), c.req.valid("param").number)),
  )
  .post(
    "/:number/top-up",
    authBodyLimit,
    authCommand,
    params,
    zValidator("json", orderChangeInput.extend({ methodId: paymentOptionId }), validationFailure),
    async (c) =>
      c.json(
        chooseTopUp(
          c.env,
          await subject(c.env, c.req.raw),
          c.req.valid("param").number,
          c.req.valid("json"),
          c.get("command"),
        ),
      ),
  )
  .post(
    "/:number/cancel",
    authBodyLimit,
    authCommand,
    params,
    zValidator("json", orderChangeInput, validationFailure),
    async (c) =>
      c.json(
        cancelBuyerOrder(
          c.env,
          await subject(c.env, c.req.raw),
          c.req.valid("param").number,
          c.req.valid("json").expectedVersion,
          c.get("command"),
        ),
      ),
  )
  .post(
    "/:number/proof",
    authBodyLimit,
    authCommand,
    params,
    zValidator("json", replaceProofInput, validationFailure),
    async (c) => {
      const { expectedVersion, proofMediaId, obligationId } = c.req.valid("json");
      return c.json(
        replaceBuyerProof(
          c.env,
          await subject(c.env, c.req.raw),
          c.req.valid("param").number,
          expectedVersion,
          proofMediaId,
          c.get("command"),
          obligationId,
        ),
      );
    },
  )
  .post(
    "/:number/repeat",
    authBodyLimit,
    authCommand,
    params,
    zValidator("json", repeatOrderInput, validationFailure),
    async (c) =>
      c.json(
        repeatBuyerOrder(
          c.env,
          await subject(c.env, c.req.raw),
          c.req.valid("param").number,
          c.req.valid("json"),
          c.get("command"),
        ),
      ),
  );
