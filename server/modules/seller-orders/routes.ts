import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { orderNumberInput } from "../../../src/shared/contracts/buyer-order";
import { compositionEdits, compositionProposal, timeChangeInput } from "../../../src/shared/contracts/order-changes";
import {
  sellerOrderCommand,
  sellerOrdersQuery,
  sellerRefundPreviewInput,
} from "../../../src/shared/contracts/seller-order";
import { packingQuery, workdayDay, workdayMonth } from "../../../src/shared/contracts/workday";
import { defaultShopTimeZone } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, authCommand, validationFailure } from "../../auth/request";
import { readSeller, type Seller } from "../../auth/roles";
import type { ShopEnv } from "../../shop/env";
import { shopTimeZoneSql } from "../../shop/time-zone";
import { refundImage } from "../checkout/refund-details";
import { proposeChanges, quoteChanges } from "../order-changes/composition";
import { pickReplacements } from "../order-changes/pick";
import { changeTime, timeAvailability } from "../order-changes/time";
import { readsSellerCatalog } from "../seller-catalog/access";
import { ensureSalesProjection } from "../seller-sales/projection";
import { browserOrderCount } from "./browser-notifications";
import { changeSellerOrder, permitted } from "./command";
import { orderListRevision, sellerOrders } from "./list";
import { sellerLiveTicket, upgradeSellerOrders } from "./live";
import { sellerOrder } from "./order";
import { sellerReceipt } from "./receipt";
import { previewSellerRefund } from "./refund-preview";
import { sellerOrderCalendar, sellerWorkday } from "./workday";
import { sellerPacking } from "./workday-packing";

type SellerOrderEnv = ShopEnv & { Variables: ShopEnv["Variables"] & { seller: Seller } };
const params = zValidator("param", z.object({ number: orderNumberInput }), validationFailure);

export const sellerOrderRoutes = new Hono<SellerOrderEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    if (c.req.path.endsWith("/live") && c.req.method === "GET")
      return upgradeSellerOrders(c.env.object, c.env, c.req.raw);
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    const paymentPath = /\/orders\/[1-9]\d*(?:\/(?:receipts\/[0-9a-f-]+|transition))?$/.test(c.req.path);
    const livePath = c.req.path.endsWith("/live-ticket") || c.req.path.endsWith("/badge");
    const canSubscribe =
      (livePath && (seller.permissions.includes("chat") || readsSellerCatalog(seller))) ||
      ((livePath || paymentPath) && seller.permissions.includes("payments"));
    if (seller.role !== "owner" && !seller.permissions.includes("orders") && !canSubscribe)
      throw new ApiError("FORBIDDEN", "Нет доступа к заказам");
    c.set("seller", seller);
    await next();
  })
  .get("/", zValidator("query", sellerOrdersQuery, validationFailure), (c) => {
    const query = c.req.valid("query");
    const seller = c.get("seller");
    if (query.focus === "receipt" || query.focus === "payment" || query.focus === "debt" || query.debt)
      permitted(seller, "payments");
    const money = seller.role === "owner" || seller.permissions.includes("payments");
    let zone = c.env.timeZone ?? defaultShopTimeZone;
    if (query.completedFrom) {
      permitted(seller, "payments");
      const settings = c.env.storage.sql
        .exec<{ zone: string; currency: string }>(
          `SELECT ${shopTimeZoneSql} AS zone,(SELECT currency FROM catalog_state WHERE id=1) AS currency`,
        )
        .one();
      zone = settings.zone;
      ensureSalesProjection(c.env.storage, zone, settings.currency);
    }
    return c.json(sellerOrders(c.env.storage, query, zone, money));
  })
  .get("/workday", zValidator("query", workdayDay, validationFailure), (c) => {
    const seller = c.get("seller");
    const timeZone = c.env.timeZone ?? defaultShopTimeZone;
    return c.json(
      sellerWorkday(
        { storage: c.env.storage, timeZone, now: Date.now() },
        seller.role === "owner" || seller.permissions.includes("payments"),
        c.req.valid("query").version,
        seller.role === "owner" || seller.permissions.includes("stock")
          ? { shop: c.env.shop.id, origin: c.env.media.MEDIA_PUBLIC_URL }
          : undefined,
      ),
    );
  })
  .get("/packing", zValidator("query", packingQuery, validationFailure), (c) => {
    permitted(c.get("seller"), "assembly");
    return c.json(
      sellerPacking(
        c.env.storage,
        c.env.timeZone ?? defaultShopTimeZone,
        Date.now(),
        c.req.valid("query").day,
        c.req.valid("query").cursor,
        { shopId: c.env.shop.id, origin: c.env.media.MEDIA_PUBLIC_URL },
      ),
    );
  })
  .get("/calendar", zValidator("query", workdayMonth, validationFailure), (c) => {
    const { month, version } = c.req.valid("query");
    return c.json(
      sellerOrderCalendar(
        { storage: c.env.storage, timeZone: c.env.timeZone ?? defaultShopTimeZone, now: Date.now() },
        month,
        version,
      ),
    );
  })
  .get(
    "/:number/receipts/:id",
    zValidator("param", z.object({ number: orderNumberInput, id: z.uuid() }), validationFailure),
    (c) => {
      permitted(c.get("seller"), "payments");
      const { number, id } = c.req.valid("param");
      return sellerReceipt(c.env, number, id);
    },
  )
  .get("/badge", (c) => {
    const { storage } = c.env;
    const rev = orderListRevision(storage);
    if (c.req.query("rev") === String(rev)) return c.json({ rev, unchanged: true as const });
    const { count } = storage.sql
      .exec<{ count: number }>("SELECT COUNT(*) AS count FROM seller_order_index WHERE stage='placed'")
      .one();
    return c.json({ rev, count, notificationCount: browserOrderCount(storage, c.get("seller")) });
  })
  .get(
    "/:number/refund/:id",
    zValidator("param", z.object({ number: orderNumberInput, id: z.uuid() }), validationFailure),
    (c) => {
      permitted(c.get("seller"), "payments");
      const { number, id } = c.req.valid("param");
      return refundImage(c.env, number, id);
    },
  )
  .post("/live-ticket", (c) => sellerLiveTicket(c.env, c.req.raw).then((ticket) => c.json(ticket)))
  .get("/:number", params, (c) =>
    c.json(sellerOrder(c.env.storage, c.req.valid("param").number, c.get("seller"), c.env.timeZone, c.env)),
  )
  .post(
    "/:number/composition/quote",
    authBodyLimit,
    params,
    zValidator("json", compositionEdits, validationFailure),
    (c) => c.json(quoteChanges(c.env, c.get("seller"), c.req.valid("param").number, c.req.valid("json"))),
  )
  .post(
    "/:number/composition",
    authBodyLimit,
    authCommand,
    params,
    zValidator("json", compositionProposal, validationFailure),
    (c) =>
      c.json(
        proposeChanges(c.env, c.get("seller"), c.req.valid("param").number, c.req.valid("json"), c.get("command")),
      ),
  )
  .get(
    "/:number/composition/pick",
    params,
    zValidator("query", z.object({ q: z.string().trim().max(120).default("") }), validationFailure),
    (c) => c.json(pickReplacements(c.env, c.req.valid("query").q)),
  )
  .get("/:number/time", params, (c) =>
    c.json(timeAvailability(c.env, { side: "seller", id: c.get("seller").accountId }, c.req.valid("param").number)),
  )
  .post(
    "/:number/time",
    authBodyLimit,
    authCommand,
    params,
    zValidator("json", timeChangeInput, validationFailure),
    (c) =>
      c.json(
        changeTime(
          c.env,
          { side: "seller", id: c.get("seller").accountId },
          c.req.valid("param").number,
          c.req.valid("json"),
          c.get("command"),
        ),
      ),
  )
  .post(
    "/:number/refund-preview",
    authBodyLimit,
    params,
    zValidator("json", sellerRefundPreviewInput, validationFailure),
    (c) => {
      permitted(c.get("seller"), "payments");
      return c.json(previewSellerRefund(c.env.storage, c.req.valid("param").number, c.req.valid("json")));
    },
  )
  .post(
    "/:number/transition",
    authBodyLimit,
    authCommand,
    params,
    zValidator("json", sellerOrderCommand, validationFailure),
    (c) => {
      const actor = c.get("seller"),
        input = c.req.valid("json");
      if (
        actor.role !== "owner" &&
        !actor.permissions.includes("orders") &&
        !["confirmTransfer", "rejectProof"].includes(input.action)
      )
        throw new ApiError("FORBIDDEN", "Недостаточно прав");
      return c.json(changeSellerOrder(c.env, actor, c.req.valid("param").number, input, c.get("command")));
    },
  );
