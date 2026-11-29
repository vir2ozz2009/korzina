import { Hono } from "hono";
import { defaultShopTimeZone } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import { readSeller } from "../../auth/roles";
import type { ShopEnv } from "../../shop/env";
import { ensureSalesProjection } from "../seller-sales/projection";
import { customerOrders } from "./history";
import { customerList } from "./list";
import { customerSummaryForSubject } from "./summary";

export const customerRoutes = new Hono<ShopEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (seller.role !== "owner" && !seller.permissions.includes("orders"))
      throw new ApiError("FORBIDDEN", "Нет доступа");
    await next();
  })
  .get("/", (c) => c.json(customerList(c.env, (key) => c.req.query(key))))
  .get("/:id", async (c) => {
    const storage = c.env.storage;
    const row = storage.sql
      .exec<{
        subject: string;
        id: string;
        name: string | null;
        phone: string | null;
        last: number;
        username: string | null;
      }>(
        `SELECT r.subject,r.id,
      (SELECT i.name FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS name,
      (SELECT i.phone FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.phone IS NOT NULL AND trim(i.phone)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS phone,
      (SELECT MAX(o.created_at) FROM orders o WHERE o.customer=r.subject) AS last, (SELECT c.telegram_username FROM carts c WHERE c.customer=r.subject) AS username FROM customer_refs r WHERE r.id=?`,
        c.req.param("id"),
      )
      .toArray()[0];
    if (!row || row.last === null) throw new ApiError("NOT_FOUND", "Покупатель не найден");
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    const currency = storage.sql
      .exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1")
      .one().currency;
    ensureSalesProjection(storage, c.env.timeZone ?? defaultShopTimeZone, currency);
    const summary = customerSummaryForSubject(
      storage,
      row.subject,
      seller.role === "owner" || seller.permissions.includes("payments"),
      currency,
    );
    const customer = {
      id: row.id,
      displayName: row.name ?? "Покупатель без имени",
      phone: row.phone,
      telegramUsername: row.username,
      confirmed: row.subject.startsWith("telegram:"),
      lastOrderAt: new Date(row.last).toISOString(),
      revision: summary.revision,
    };
    return c.json({ customer, summary });
  })
  .get("/:id/orders", async (c) => {
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    return c.json(
      customerOrders(
        c.env.storage,
        c.req.param("id"),
        c.req.query("filter") ?? "all",
        c.req.query("cursor"),
        seller.role === "owner" || seller.permissions.includes("payments"),
      ),
    );
  });
