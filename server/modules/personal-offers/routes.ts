import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { personalOfferInput } from "../../../src/shared/contracts/personal-offer";
import { calendarDate, defaultShopTimeZone, shopDateTime, shopDayStart } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, authCommand, validationFailure } from "../../auth/request";
import { readSeller } from "../../auth/roles";
import { staffBot } from "../../platform/team/bot";
import { executeCommand } from "../../shop/commands";
import type { ShopEnv } from "../../shop/env";
import { schedulePlatformOrders } from "../../shop/order-projection";
import { ensureSalesProjection } from "../seller-sales/projection";
import { audience } from "./audience";
import { batchInput, batchItems, batchResult, createBatch, processBatch } from "./batch";
import { batchRevocationItems, createBatchRevocation, processBatchRevocation } from "./batch-revoke";
import { personalOfferDetail, personalOfferEvents } from "./details";
import { personalExample, personalExampleInput } from "./example";
import { exampleRecipient, exampleRecipientInput } from "./example-recipient";
import { issuePersonalOffer } from "./issue";
import { promoResult } from "./notification";
import { notificationPreview } from "./notification-preview";
import { recipients } from "./recipients";
import { revokePersonalOffer } from "./revoke";
import { sellerPersonalOffers } from "./seller-list";

export const personalOfferRoutes = new Hono<ShopEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (seller.role !== "owner" && seller.teamRole !== "manager") throw new ApiError("FORBIDDEN", "Нет доступа");
    await next();
  })
  .get("/audience", (c) => c.json(audience(c.env, (key) => c.req.query(key))))
  .get("/recipients", (c) => c.json(recipients(c.env.storage, c.req.query("query") ?? "", c.req.query("cursor"))))
  .get("/", (c) =>
    c.json(
      sellerPersonalOffers(
        c.env.storage,
        c.req.query("recipientId"),
        c.req.query("filter"),
        c.req.query("cursor"),
        c.req.query("query"),
      ),
    ),
  )
  .post("/batches", authBodyLimit, authCommand, zValidator("json", batchInput, validationFailure), async (c) => {
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (!c.env.features.promotions) throw new ApiError("FEATURE_DISABLED", "Акции выключены");
    const input = c.req.valid("json");
    let cutoff: number | null = null;
    if (input.selection.type === "all") {
      if (input.selection.inactiveDays !== null) {
        const zone = c.env.timeZone ?? defaultShopTimeZone;
        const currency = c.env.storage.sql
          .exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1")
          .one().currency;
        ensureSalesProjection(c.env.storage, zone, currency);
        const days = input.selection.inactiveDays;
        cutoff =
          days > 2_000_000
            ? Number.MIN_SAFE_INTEGER
            : shopDayStart(calendarDate(shopDateTime(Date.now(), zone).date, -days), zone);
      }
    }
    const channel = await staffBot(c.env.platform, c.env.shop.id);
    const result = executeCommand(
      c.env.storage,
      c.env.db,
      `personal-batch:${seller.accountId}`,
      c.get("command"),
      () => {
        if (
          input.selection.type === "all" &&
          input.selection.filterDate &&
          input.selection.filterDate !== shopDateTime(Date.now(), c.env.timeZone ?? defaultShopTimeZone).date
        )
          throw new ApiError("VERSION_CONFLICT", "Дата магазина изменилась. Обновите выбор.");
        return { status: 200, body: { id: createBatch(c.env.storage, seller.accountId, input, cutoff) } };
      },
    );
    const output = processBatch(c.env.storage, result.body.id, seller.accountId, c.env.timeZone, channel?.id);
    await schedulePlatformOrders(c.env.storage);
    return c.json(output);
  })
  .get("/batches/:id", (c) => c.json(batchResult(c.env.storage, c.req.param("id"))))
  .get("/batches/:id/items", (c) => c.json(batchItems(c.env.storage, c.req.param("id"), c.req.query("cursor"))))
  .get("/batch-revocations/:id/items", (c) =>
    c.json(batchRevocationItems(c.env.storage, c.req.param("id"), c.req.query("cursor"))),
  )
  .post("/batches/:id/run", authBodyLimit, authCommand, async (c) => {
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (!c.env.features.promotions) throw new ApiError("FEATURE_DISABLED", "Акции выключены");
    const channel = await staffBot(c.env.platform, c.env.shop.id);
    const output = processBatch(c.env.storage, c.req.param("id"), seller.accountId, c.env.timeZone, channel?.id);
    await schedulePlatformOrders(c.env.storage);
    return c.json(output);
  })
  .post("/batches/:id/retry", authBodyLimit, authCommand, async (c) => {
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (!c.env.features.promotions) throw new ApiError("FEATURE_DISABLED", "Акции выключены");
    const id = c.req.param("id");
    executeCommand(c.env.storage, c.env.db, `personal-batch-retry:${seller.accountId}:${id}`, c.get("command"), () => {
      batchResult(c.env.storage, id);
      c.env.storage.sql.exec(
        "UPDATE personal_issue_batch_items SET state='pending',error=NULL WHERE batch_id=? AND state='failed'",
        id,
      );
      return { status: 200, body: { id } };
    });
    const channel = await staffBot(c.env.platform, c.env.shop.id);
    const output = processBatch(c.env.storage, id, seller.accountId, c.env.timeZone, channel?.id);
    await schedulePlatformOrders(c.env.storage);
    return c.json(output);
  })
  .post("/batches/:id/revoke", authBodyLimit, authCommand, async (c) => {
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    const batchId = c.req.param("id");
    const result = executeCommand(
      c.env.storage,
      c.env.db,
      `personal-batch-revoke:${seller.accountId}:${batchId}`,
      c.get("command"),
      () => ({ status: 200, body: { id: createBatchRevocation(c.env.storage, batchId) } }),
    );
    return c.json(processBatchRevocation(c.env.storage, result.body.id, seller.accountId, c.env.timeZone));
  })
  .post("/batch-revocations/:id/run", authBodyLimit, authCommand, async (c) => {
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    return c.json(processBatchRevocation(c.env.storage, c.req.param("id"), seller.accountId, c.env.timeZone));
  })
  .post("/batch-revocations/:id/retry", authBodyLimit, authCommand, async (c) => {
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    const id = c.req.param("id");
    executeCommand(
      c.env.storage,
      c.env.db,
      `personal-batch-revoke-retry:${seller.accountId}:${id}`,
      c.get("command"),
      () => {
        if (!c.env.storage.sql.exec("SELECT 1 FROM personal_batch_revocations WHERE id=?", id).toArray().length)
          throw new ApiError("NOT_FOUND", "Отзыв не найден");
        c.env.storage.sql.exec(
          "UPDATE personal_batch_revoke_items SET state='pending',error=NULL WHERE revocation_id=? AND state='failed'",
          id,
        );
        return { status: 200, body: { id } };
      },
    );
    return c.json(processBatchRevocation(c.env.storage, id, seller.accountId, c.env.timeZone));
  })
  .post(
    "/notification-preview",
    authBodyLimit,
    zValidator("json", exampleRecipientInput, validationFailure),
    async (c) => c.json(await notificationPreview(c.env, c.req.valid("json").selection)),
  )
  .post("/example-recipient", authBodyLimit, zValidator("json", exampleRecipientInput, validationFailure), (c) =>
    c.json(exampleRecipient(c.env, c.req.valid("json").selection)),
  )
  .post("/example", authBodyLimit, zValidator("json", personalExampleInput, validationFailure), (c) =>
    c.json(personalExample(c.env, c.req.valid("json"))),
  )
  .get("/example-source", async (c) => {
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (seller.role !== "owner" && !seller.permissions.includes("orders")) return c.json({ lines: [] });
    const recipient = c.req.query("recipientId") ?? "";
    const row = c.env.storage.sql
      .exec<{ snapshot: string }>(
        "SELECT o.snapshot FROM orders o JOIN customer_refs r ON r.subject=o.customer WHERE r.id=? ORDER BY o.created_at DESC,o.number DESC LIMIT 1",
        recipient,
      )
      .toArray()[0];
    const snapshot = row
      ? (JSON.parse(row.snapshot) as { lines?: { variantId: string; quantity: number; priceMinor: number }[] })
      : undefined;
    return c.json({
      lines: (snapshot?.lines ?? [])
        .slice(0, 50)
        .map(({ variantId, quantity, priceMinor }) => ({ variantId, quantity, priceMinor })),
    });
  })
  .post("/", authBodyLimit, authCommand, zValidator("json", personalOfferInput, validationFailure), async (c) => {
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    const input = c.req.valid("json");
    const channel = await staffBot(c.env.platform, c.env.shop.id);
    const result = executeCommand(
      c.env.storage,
      c.env.db,
      `personal-offer:${seller.accountId}`,
      c.get("command"),
      () => {
        if (!c.env.features.promotions) throw new ApiError("FEATURE_DISABLED", "Акции выключены");
        const offer = issuePersonalOffer(c.env.storage, input, seller.accountId, c.env.timeZone, channel?.id);
        return { status: 200, body: offer };
      },
    );
    await schedulePlatformOrders(c.env.storage);
    return c.json(result.body);
  })
  .get("/:id", (c) =>
    c.json({
      ...personalOfferDetail(c.env.storage, c.req.param("id")),
      notification: promoResult(c.env.storage, c.req.param("id")),
    }),
  )
  .get("/:id/events", async (c) => {
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    return c.json(
      personalOfferEvents(
        c.env.storage,
        c.req.param("id"),
        seller.role === "owner" || seller.permissions.includes("orders"),
        c.req.query("cursor"),
        seller.role === "owner" || seller.permissions.includes("payments"),
      ),
    );
  })
  .post(
    "/:id/revoke",
    authBodyLimit,
    authCommand,
    zValidator("json", z.strictObject({ expectedRevision: z.number().int().nonnegative() }), validationFailure),
    async (c) => {
      const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
      const id = c.req.param("id");
      const result = executeCommand(
        c.env.storage,
        c.env.db,
        `personal-revoke:${seller.accountId}:${id}`,
        c.get("command"),
        () => {
          const updated = revokePersonalOffer(
            c.env.storage,
            id,
            c.req.valid("json").expectedRevision,
            seller.accountId,
            c.env.timeZone,
          );
          return { status: 200, body: updated };
        },
      );
      await schedulePlatformOrders(c.env.storage);
      return c.json(result.body);
    },
  );
