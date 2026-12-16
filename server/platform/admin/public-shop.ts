import { Hono } from "hono";
import { ApiError } from "../../../src/shared/errors";
import { storefrontUrl } from "../storefront-url";

export const publicShop = new Hono<{ Bindings: Env }>().get("/:id", async (c) => {
  const row = await c.env.PLATFORM.withSession("first-primary")
    .prepare(
      "SELECT s.slug FROM shops s WHERE s.id=? AND s.status IN ('draft','active','paused') AND NOT EXISTS (SELECT 1 FROM platform_settings p WHERE p.key='address-pending:' || s.id)",
    )
    .bind(c.req.param("id"))
    .first<{ slug: string }>();
  if (!row) throw new ApiError("SHOP_NOT_FOUND", "Магазин не найден");
  c.header("Cache-Control", "no-store");
  const url = new URL(storefrontUrl(c.req.url, c.env.APP_ENV, row.slug));
  if (c.req.query("destination") === "seller") {
    const order = c.req.query("order");
    const chat = c.req.query("chat");
    const product = c.req.query("product");
    url.pathname = order && /^[1-9]\d{0,14}$/u.test(order) ? `/seller/orders/${order}` : "/seller";
    if (chat && /^[1-9]\d{0,14}$/u.test(chat)) url.pathname = `/seller/orders/${chat}/chat`;
    if (c.req.query("receipt") === "1") url.searchParams.set("action", "receipt");
    if (product && /^[a-zA-Z0-9_-]{1,120}$/.test(product)) {
      url.pathname = `/seller/products/${encodeURIComponent(product)}`;
    }
    url.searchParams.set("store", row.slug);
  }
  const application = c.req.query("application"),
    productId = c.req.query("product");
  if (application && /^[a-zA-Z0-9_-]{1,120}$/u.test(application))
    url.pathname = `${c.req.query("destination") === "seller" ? "/seller" : ""}/applications/${encodeURIComponent(application)}`;
  else if (c.req.query("destination") !== "seller" && productId && /^[a-zA-Z0-9_-]{1,120}$/u.test(productId)) {
    url.pathname = `/p/${encodeURIComponent(productId)}`;
    const variant = c.req.query("variant");
    if (variant && /^[a-zA-Z0-9_-]{1,120}$/u.test(variant)) url.searchParams.set("variant", variant);
  }
  return c.redirect(url.href, 302);
});
