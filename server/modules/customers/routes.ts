import { Hono } from "hono";
import { defaultShopTimeZone } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import { readSeller } from "../../auth/roles";
import type { ShopEnv } from "../../shop/env";
import { ensureSalesProjection } from "../seller-sales/projection";
import { customerOrders } from "./history";
import { customerSummaryForSubject } from "./summary";

export const customerRoutes = new Hono<ShopEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
    if (seller.role !== "owner" && !seller.permissions.includes("orders"))
      throw new ApiError("FORBIDDEN", "Нет доступа");
    await next();
  })
  .get("/", (c) => {
    const q = (c.req.query("query") ?? "").trim().toLocaleLowerCase("ru");
    const digits = q.replace(/\D/gu, "");
    if (q && ((digits && digits.length < 4) || (!digits && q.length < 2)))
      throw new ApiError("VALIDATION", "Введите минимум 2 буквы или 4 цифры");
    const storage = c.env.storage;
    const revision = storage.sql
      .exec<{ rev: string }>("SELECT value AS rev FROM settings WHERE key='seller_orders_revision'")
      .one().rev;
    const cursor = c.req.query("cursor");
    let after: { rev: string; q: string; shop: string; last: number; id: string } | undefined;
    if (cursor) {
      try {
        const value = JSON.parse(cursor);
        if (
          value.rev !== revision ||
          value.q !== q ||
          value.shop !== c.env.shop.id ||
          !Number.isSafeInteger(value.last) ||
          typeof value.id !== "string"
        )
          throw new Error();
        after = value;
      } catch {
        throw new ApiError("VERSION_CONFLICT", "Список обновился");
      }
    }
    const rows = storage.sql
      .exec<{
        id: string;
        name: string | null;
        phone: string | null;
        last: number;
        confirmed: number;
        inProgress: number;
      }>(
        `WITH customers AS (SELECT r.id,
        (SELECT i.name FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS name,
        (SELECT i.name_key FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS name_key,
        (SELECT i.phone FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.phone IS NOT NULL AND trim(i.phone)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS phone,
        (SELECT MAX(o.created_at) FROM orders o WHERE o.customer=r.subject) AS last,
        (SELECT COUNT(*) FROM orders o WHERE o.customer=r.subject AND o.status IN ('placed','accepted','ready','handed')) AS inProgress,
        r.subject LIKE 'telegram:%' AS confirmed FROM customer_refs r)
        SELECT id,name,phone,last,confirmed,inProgress FROM customers
        WHERE last IS NOT NULL AND (?='' OR (CASE WHEN ?<>'' THEN instr(replace(replace(replace(replace(replace(coalesce(phone,''),'+',''),' ',''),'-',''),'(',''),')',''),?)>0 ELSE instr(coalesce(name_key,''),?)>0 END))
        AND (? IS NULL OR last<? OR (last=? AND id>?)) ORDER BY last DESC,id ASC LIMIT 11`,
        q,
        digits,
        digits,
        q,
        after?.last ?? null,
        after?.last ?? null,
        after?.last ?? null,
        after?.id ?? "",
      )
      .toArray();
    const last = rows[9];
    return c.json({
      items: rows.slice(0, 10).map((row) => ({
        id: row.id,
        displayName: row.name ?? "Покупатель без имени",
        phone: row.phone,
        confirmed: !!row.confirmed,
        inProgress: row.inProgress,
        lastOrderAt: new Date(row.last).toISOString(),
        revision,
      })),
      nextCursor:
        rows.length > 10 && last
          ? JSON.stringify({ rev: revision, q, shop: c.env.shop.id, last: last.last, id: last.id })
          : null,
      revision,
      asOf: new Date().toISOString(),
    });
  })
  .get("/:id", async (c) => {
    const storage = c.env.storage;
    const row = storage.sql
      .exec<{ subject: string; id: string; name: string | null; phone: string | null; last: number }>(
        `SELECT r.subject,r.id,
      (SELECT i.name FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.name IS NOT NULL AND trim(i.name)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS name,
      (SELECT i.phone FROM orders o JOIN seller_order_index i ON i.number=o.number WHERE o.customer=r.subject AND i.phone IS NOT NULL AND trim(i.phone)<>'' ORDER BY o.created_at DESC,o.number DESC LIMIT 1) AS phone,
      (SELECT MAX(o.created_at) FROM orders o WHERE o.customer=r.subject) AS last FROM customer_refs r WHERE r.id=?`,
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
