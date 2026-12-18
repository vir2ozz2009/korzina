import { Hono } from "hono";
import { handleError, notFound } from "../middleware/errors";
import { requireFeature } from "../middleware/feature";
import { customerAuth } from "../modules/auth/routes";
import { broadcastRoutes } from "../modules/broadcasts/routes";
import { cartRoutes } from "../modules/cart/routes";
import { cashbackBuyerRoutes } from "../modules/cashback/buyer-routes";
import { cashbackSellerRoutes } from "../modules/cashback/routes";
import { catalogRoutes } from "../modules/catalog/routes";
import { buyerOrderRoutes } from "../modules/checkout/buyer-order-routes";
import { purchaseRoutes } from "../modules/checkout/routes";
import { sellerPaymentRoutes } from "../modules/checkout/seller-payment-routes";
import { customerRoutes } from "../modules/customers/routes";
import { diagnostics } from "../modules/diagnostics/routes";
import {
  favoriteProductBuyerRoutes,
  favoriteProductPublicRoutes,
  favoriteProductSellerRoutes,
} from "../modules/favorite-product/routes";
import { favoritesRoutes } from "../modules/favorites/routes";
import { pauseStatus } from "../modules/fulfillment/pause";
import { receivingRoutes } from "../modules/fulfillment/routes";
import { sellerReceivingRoutes } from "../modules/fulfillment/seller-routes";
import { resolveFulfillment } from "../modules/fulfillment/service";
import { storefrontReceiving } from "../modules/fulfillment/storefront-receiving";
import { buyerApplicationRoutes, sellerApplicationRoutes } from "../modules/made-to-order/routes";
import { materialPublicRoutes, materialSellerRoutes } from "../modules/materials/routes";
import { mediaRoutes } from "../modules/media/routes";
import { buyerChatRoutes, sellerChatRoutes } from "../modules/order-chat/routes";
import { personalOfferRoutes } from "../modules/personal-offers/routes";
import { profileRoutes } from "../modules/profile/routes";
import { sellerPromoRoutes } from "../modules/promo/routes";
import { referralBuyerRoutes, referralSellerRoutes } from "../modules/referrals/routes";
import { regularBuyerRoutes, regularSellerRoutes } from "../modules/regular-orders/routes";
import { restockRoutes } from "../modules/restock/routes";
import { reviewsBuyerRoutes, reviewsPublicRoutes, reviewsSellerRoutes } from "../modules/reviews/routes";
import { sellerCatalogRoutes } from "../modules/seller-catalog/routes";
import { sellerMoneyRoutes } from "../modules/seller-money/routes";
import { sellerOrderRoutes } from "../modules/seller-orders/routes";
import { sellerSalesRoutes } from "../modules/seller-sales/routes";
import { sellerTableRoutes } from "../modules/seller-tables/routes";
import { revisionResponse } from "../revisions";
import type { ShopEnv } from "./env";
import { readPublicSettings } from "./public-settings";
import { sellerProfileRoutes } from "./seller-profile-routes";

export function shopRoutes() {
  return (
    new Hono<ShopEnv>()
      .onError(handleError)
      // Public ingress is rate-limited by the Worker. A catalog page may make several private Shop reads.
      .get("/shop", async (c) => {
        const settings = readPublicSettings(c.env.db, c.env.features.favoriteProduct, c.env.favoriteProductReset);
        const fulfillment = resolveFulfillment(settings.fulfillment, c.env.features.maps);
        const now = Date.now();
        const receiving =
          c.req.query("receiving") === "1" && c.env.shop.status !== "paused"
            ? storefrontReceiving(c.env.storage, c.env.features.maps, settings.timeZone, now, fulfillment)
            : undefined;
        const banners = receiving?.banners ?? pauseStatus(fulfillment, settings.timeZone, now).banners;
        return c.json({
          ...c.env.shop,
          name: settings.name ?? c.env.shop.name,
          theme: settings.theme,
          timeZone: settings.timeZone,
          profile: settings.profile,
          orderBanners: banners.length ? banners : undefined,
          receiving,
          favoriteProductPublished: settings.favoriteProductPublished,
          features: c.env.features,
        });
      })
      .route("/applications", buyerApplicationRoutes)
      .route("/seller/applications", sellerApplicationRoutes)
      .route("/restock", restockRoutes)
      .route("/auth", customerAuth)
      .route("/cart", cartRoutes)
      .route("/cashback", cashbackBuyerRoutes)
      .route("/referrals", referralBuyerRoutes)
      .route("/regular-orders", regularBuyerRoutes)
      .route("/favorite-product", favoriteProductBuyerRoutes)
      .route("/favorite-product/terms", favoriteProductPublicRoutes)
      .route("/receiving", receivingRoutes)
      .route("/", purchaseRoutes)
      .route("/orders/chat", buyerChatRoutes)
      .route("/orders", buyerOrderRoutes)
      .route("/seller/broadcasts", broadcastRoutes)
      .route("/seller/catalog", sellerCatalogRoutes)
      .route("/seller/tables", sellerTableRoutes)
      .route("/seller/orders", sellerOrderRoutes)
      .route("/seller/customers", customerRoutes)
      .route("/seller/personal-offers", personalOfferRoutes)
      .route("/seller/chat", sellerChatRoutes)
      .route("/seller/receiving", sellerReceivingRoutes)
      .route("/seller/payments", sellerPaymentRoutes)
      .route("/seller/profile", sellerProfileRoutes)
      .route("/seller/statistics", sellerSalesRoutes)
      .route("/seller/promotions", sellerPromoRoutes)
      .route("/seller/cashback", cashbackSellerRoutes)
      .route("/seller/referrals", referralSellerRoutes)
      .route("/seller/regular-orders", regularSellerRoutes)
      .route("/seller/favorite-product", favoriteProductSellerRoutes)
      .route("/seller/money", sellerMoneyRoutes)
      .route("/favorites", favoritesRoutes)
      .route("/profile", profileRoutes)
      .route("/reviews/public", reviewsPublicRoutes)
      .route("/reviews", reviewsBuyerRoutes)
      .route("/seller/reviews", reviewsSellerRoutes)
      .route("/materials", materialPublicRoutes)
      .route("/seller/materials", materialSellerRoutes)
      .route("/catalog", catalogRoutes)
      .route("/media", mediaRoutes)
      // Demo/localhost-only availability probe, not the cashback product (A4).
      .get("/diagnostics/features/cashback", requireFeature("cashback"), (c) =>
        c.json({ feature: "cashback", enabled: true }),
      )
      .get("/diagnostics/revision", (c) => revisionResponse(c.req.raw, 1, () => ({ ok: true })))
      .route("/diagnostics", diagnostics)
      .notFound(notFound)
  );
}
