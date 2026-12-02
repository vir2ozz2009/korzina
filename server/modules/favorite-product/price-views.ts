import type { z } from "zod";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { favoriteExampleInput } from "../../../src/shared/contracts/favorite-product";
import { ApiError } from "../../../src/shared/errors";
import type { ShopEnv } from "../../shop/env";
import { checkFulfillment, readFulfillment } from "../fulfillment/service";
import { pricePromoCart } from "../promo/cart";
import { deliveryContextFor } from "../promo/delivery-calculation";
import { readExampleCart } from "../promo/example-cart";
import { exampleReceiving } from "../promo/example-selection";
import { favoriteProductById } from "./assortment";
import { selectionCalendar } from "./calendar";
import { favoriteCartState } from "./cart-context";
import { favoriteShopContext } from "./context";
import { assortmentContains, validateFavoriteTerms } from "./program";
import { projectFavoriteProduct } from "./projection";

type Env = ShopEnv["Bindings"];
export function favoritePrices(env: Env, subject: string, now = Date.now()) {
  const projection = projectFavoriteProduct(env.storage, subject, {
    enabled: env.features.favoriteProduct,
    resetRevision: env.favoriteProductReset,
    now,
  });
  const favoriteProduct = favoriteCartState(projection);
  const { currency } = favoriteShopContext(env.storage);
  const product = favoriteProduct?.activeProductId
    ? favoriteProductById(env, favoriteProduct.activeProductId, favoriteProduct.rateBps, currency, now)
    : null;
  return { currency, favoriteProduct: favoriteProduct ?? null, product };
}
export function favoriteExample(env: Env, input: z.infer<typeof favoriteExampleInput>, now = Date.now()) {
  const { terms, productId } = input;
  const { currency, timeZone } = favoriteShopContext(env.storage);
  validateFavoriteTerms(env.storage, terms, timeZone, now);
  const item = productId ? favoriteProductById(env, productId, terms.rateBps, currency, now) : null;
  if (productId && (!item || !assortmentContains(terms, productId)))
    throw new ApiError("VALIDATION", "Выберите доступный товар из программы");
  const eligible = !terms.threshold || input.participates;
  const assignment =
    input.selected && eligible && item
      ? { productId: item.productId, ...selectionCalendar(now, timeZone, terms), timeZone }
      : null;
  const active = assignment && assignment.startAt <= now ? assignment : null;
  const cart: Cart = readExampleCart(env, input.lines, currency, now, env.features.promotions);
  cart.favoriteProduct = {
    programRevision: 0,
    choiceRevision: 0,
    rateBps: terms.rateBps,
    activeProductId: active?.productId ?? null,
    currentProductId: active?.productId ?? null,
    futureProductId: active ? null : (assignment?.productId ?? null),
    nextChangeAt: active ? active.endAt : (assignment?.startAt ?? null),
  };
  const settings = readFulfillment(env.storage, env.features.maps);
  const receiving = settings.pickup ? { mode: "pickup" as const } : exampleReceiving(settings);
  const deliveryContext = deliveryContextFor(receiving ? checkFulfillment(settings, receiving) : null);
  const minimumMinor =
    env.storage.sql
      .exec<{ v: number | null }>(
        "SELECT json_extract(value,'$.minimumMinor') AS v FROM settings WHERE key='purchase_payment'",
      )
      .toArray()[0]?.v ?? 0;
  const priced = pricePromoCart(
    env.storage,
    "favorite-example",
    true,
    cart,
    { code: env.features.promotions ? (input.code ?? null) : null, alternative: null },
    now,
    env.features.promotions,
    { deliveryContext, minimumMinor },
  );
  return { cart: priced, product: item, assignment, participates: eligible, currency, timeZone, terms };
}
