import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { cartCommandInput } from "../../../src/shared/contracts/cart";
import { ApiError } from "../../../src/shared/errors";
import { authBodyLimit, validationFailure } from "../../auth/request";
import { idempotency } from "../../middleware/idempotency";
import { acceptsCheckout, type ShopEnv } from "../../shop/env";
import { checkTopupAdd } from "../checkout/topup";
import { readPricingCustomer } from "../favorite-product/cart-context";
import { personalCartOffers } from "../personal-offers/cart-list";
import { listPublicCartPromos } from "../promo/public-cart";
import { readCartState } from "./cart-state";
import { changeCart, readCart } from "./service";

export const cartRoutes = new Hono<ShopEnv>()
  .get("/", async (c) => {
    const session = await readPricingCustomer(c.env, c.req.raw);
    return c.json(
      readCart(c.env.storage, session?.subject ?? "", {
        codesCursor: c.req.query("codesCursor"),
        id: c.env.shop.id,
        mediaOrigin: c.env.media.MEDIA_PUBLIC_URL,
        madeToOrder: c.env.features.madeToOrder,
        promotions: c.env.features.promotions,
        cashback: c.env.features.cashback,
        favoriteProduct: c.env.features.favoriteProduct,
        favoriteProductReset: c.env.favoriteProductReset,
        maps: c.env.features.maps,
        timeZone: c.env.timeZone,
      }),
    );
  })
  .get("/promotions", async (c) => {
    c.header("Cache-Control", "private, no-store");
    if (!c.env.features.promotions) throw new ApiError("FORBIDDEN", "Акции недоступны");
    const session = await readPricingCustomer(c.env, c.req.raw);
    const customer = session?.subject ?? "";
    const now = Date.now();
    const { cart } = readCartState(c.env.storage, customer, {
      id: c.env.shop.id,
      mediaOrigin: c.env.media.MEDIA_PUBLIC_URL,
      promotions: true,
      favoriteProduct: c.env.features.favoriteProduct,
      favoriteProductReset: c.env.favoriteProductReset,
      now,
    });
    return c.json(listPublicCartPromos(c.env.storage, customer, cart, now));
  })
  .get("/personal-offers", async (c) => {
    c.header("Cache-Control", "private, no-store");
    if (!c.env.features.promotions) throw new ApiError("FORBIDDEN", "Акции недоступны");
    const session = await readPricingCustomer(c.env, c.req.raw);
    const customer = session?.subject ?? "";
    const now = Date.now();
    const { cart } = readCartState(c.env.storage, customer, {
      id: c.env.shop.id,
      mediaOrigin: c.env.media.MEDIA_PUBLIC_URL,
      promotions: true,
      favoriteProduct: c.env.features.favoriteProduct,
      favoriteProductReset: c.env.favoriteProductReset,
      now,
    });
    return c.json(personalCartOffers(c.env.storage, customer, cart, now));
  })
  .post("/", authBodyLimit, idempotency, zValidator("json", cartCommandInput, validationFailure), async (c) => {
    const session = await readPricingCustomer(c.env, c.req.raw);
    if (!session) throw new ApiError("UNAUTHORIZED", "Нужна сессия покупателя");
    if (!acceptsCheckout(c.env)) throw new ApiError("FORBIDDEN", "Магазин временно закрыт");
    const result = changeCart(
      c.env.storage,
      session.subject,
      {
        id: c.env.shop.id,
        mediaOrigin: c.env.media.MEDIA_PUBLIC_URL,
        madeToOrder: c.env.features.madeToOrder,
        promotions: c.env.features.promotions,
        cashback: c.env.features.cashback,
        favoriteProduct: c.env.features.favoriteProduct,
        favoriteProductReset: c.env.favoriteProductReset,
        maps: c.env.features.maps,
        timeZone: c.env.timeZone,
      },
      c.req.valid("json"),
      c.get("command"),
      (goal, variant, revision) => checkTopupAdd(c.env, session.subject, goal, variant, revision),
    );
    return c.json(result);
  });
