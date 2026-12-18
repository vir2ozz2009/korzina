import { createMiddleware } from "hono/factory";
import { ApiError } from "../../src/shared/errors";
import { forwardToShop } from "../shop/forward";
import { readFeatureSnapshot } from "./features";
import { shopContexts } from "./shop-context";

export const sellerOrderGateway = createMiddleware<{ Bindings: Env }>(async (c) => {
  const store = c.req.query("store");
  if (!store || !/^[a-z0-9-]{1,63}$/u.test(store)) throw new ApiError("VALIDATION", "Выберите магазин");
  // Production resolves only registered hosts; query selectors are limited to demo/preview.
  const origin = new URL(c.env.APP_ENV === "production" ? `https://${store}.korzina.app/` : "http://localhost/");
  if (c.env.APP_ENV !== "production") origin.searchParams.set("shop", store);
  const shop = await shopContexts.read(new Request(origin), c.env);
  if (
    c.req.path.startsWith("/api/seller/promotions") ||
    c.req.path.startsWith("/api/seller/personal-offers") ||
    c.req.path.startsWith("/api/seller/cashback") ||
    c.req.path.startsWith("/api/seller/referrals") ||
    c.req.path.startsWith("/api/seller/regular-orders") ||
    c.req.path.startsWith("/api/seller/favorite-product") ||
    c.req.path.startsWith("/api/seller/applications") ||
    c.req.path.startsWith("/api/seller/catalog") ||
    c.req.path.startsWith("/api/seller/tables")
  ) {
    return forwardToShop(c, { ...shop, ...(await readFeatureSnapshot(c.env.PLATFORM, shop.id)) });
  }
  return forwardToShop(c, shop);
});
