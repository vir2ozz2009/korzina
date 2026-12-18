import { zValidator } from "@hono/zod-validator";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { tableApplyInput, tableOrderPeriod } from "../../../src/shared/contracts/seller-tables";
import { auditFilters } from "../../../src/shared/contracts/staff";
import { ApiError } from "../../../src/shared/errors";
import { authCommand, validationFailure } from "../../auth/request";
import { readSeller, type Seller } from "../../auth/roles";
import type { ShopEnv } from "../../shop/env";
import { tableAudit, tableAuditChanges } from "./history";
import { exportOrders } from "./orders-export";
import { exportProducts } from "./products-export";
import { applyProducts, previewResult, uploadProducts } from "./service";
import { maxFileBytes } from "./workbook";

type TablesEnv = ShopEnv & { Variables: ShopEnv["Variables"] & { seller: Seller } };
function allowed(seller: Seller, permissions: ("products" | "stock" | "exports")[]) {
  if (seller.role !== "owner" && permissions.some((p) => !seller.permissions.includes(p)))
    throw new ApiError("FORBIDDEN", "Недостаточно прав");
}
async function permission(c: Context<TablesEnv>, permissions: ("products" | "stock" | "exports")[]) {
  const seller = await readSeller(c.req.raw, c.env.platform, c.env.shop.id);
  allowed(seller, permissions);
  return seller;
}
function file(c: Context<TablesEnv>, bytes: ArrayBuffer, kind: string) {
  c.header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  c.header("Content-Disposition", `attachment; filename="${kind}-${new Date().toISOString().slice(0, 10)}.xlsx"`);
  c.header("X-Content-Type-Options", "nosniff");
  return c.body(bytes);
}
export const sellerTableRoutes = new Hono<TablesEnv>()
  .use("*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    c.set("seller", await readSeller(c.req.raw, c.env.platform, c.env.shop.id));
    await next();
  })
  .get("/access", (c) => {
    const seller = c.get("seller");
    if (seller.role !== "owner" && !seller.permissions.some((p) => p === "products" || p === "exports"))
      throw new ApiError("FORBIDDEN", "Недостаточно прав");
    return c.json(c.env.storage.sql.exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1").one());
  })
  .get("/audit", zValidator("query", auditFilters, validationFailure), (c) => {
    const seller = c.get("seller");
    if (seller.role !== "owner" && !seller.permissions.includes("shop_audit"))
      throw new ApiError("FORBIDDEN", "Недостаточно прав");
    return c.json(tableAudit(c.env.storage, c.req.valid("query")));
  })
  .get("/history/:id", (c) => {
    const seller = c.get("seller");
    if (seller.role !== "owner" && !seller.permissions.includes("shop_audit"))
      throw new ApiError("FORBIDDEN", "Недостаточно прав");
    allowed(seller, ["products", "stock"]);
    const after = Number(c.req.query("after") ?? -1);
    if (!Number.isSafeInteger(after) || after < -1) throw new ApiError("VALIDATION", "Некорректная страница");
    return c.json(tableAuditChanges(c.env.storage, c.req.param("id"), after));
  })
  .get("/products", async (c) => {
    allowed(c.get("seller"), ["products"]);
    const bytes = await exportProducts(c.env);
    await permission(c, ["products"]);
    return file(c, bytes, "products");
  })
  .get("/orders", zValidator("query", tableOrderPeriod, validationFailure), async (c) => {
    allowed(c.get("seller"), ["exports"]);
    const bytes = await exportOrders(c.env, c.req.valid("query"));
    await permission(c, ["exports"]);
    return bytes ? file(c, bytes, "orders") : c.json({ empty: true as const, message: "Заказов за этот период нет" });
  })
  .get("/previews/:id", (c) => {
    allowed(c.get("seller"), ["products", "stock"]);
    return c.json(previewResult(c.env.storage, c.get("seller").accountId, c.req.param("id")));
  })
  .post(
    "/preview",
    bodyLimit({
      maxSize: maxFileBytes,
      onError: () => {
        throw new ApiError("PAYLOAD_TOO_LARGE", "Файл больше 10 МБ");
      },
    }),
    async (c) => {
      allowed(c.get("seller"), ["products", "stock"]);
      const bytes = new Uint8Array(await c.req.arrayBuffer());
      const result = await uploadProducts(c.env, c.get("seller").accountId, bytes);
      await permission(c, ["products", "stock"]);
      return c.json(result);
    },
  )
  .post(
    "/apply",
    bodyLimit({ maxSize: 4096 }),
    authCommand,
    zValidator("json", tableApplyInput, validationFailure),
    async (c) => {
      await permission(c, ["products", "stock"]);
      return c.json(applyProducts(c.env, c.get("seller").accountId, c.req.valid("json"), c.get("command")));
    },
  );
