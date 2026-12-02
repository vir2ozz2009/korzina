import type { z } from "zod";
import type { Cart } from "../../../src/shared/contracts/cart";
import { cashbackProgram } from "../../../src/shared/contracts/cashback";
import type { favoriteExampleInput } from "../../../src/shared/contracts/favorite-product";
import { ApiError } from "../../../src/shared/errors";
import { addMinor, subtractMinor } from "../../../src/shared/money";
import type { ShopEnv } from "../../shop/env";
import { calculateCashback } from "../cashback/calculate";
import { checkFulfillment, readFulfillment } from "../fulfillment/service";
import { deliveryContextFor } from "../promo/delivery-calculation";
import { readExampleCart } from "../promo/example-cart";
import { exampleReceiving } from "../promo/example-selection";
import { favoriteProductById } from "./assortment";
import { selectionCalendar } from "./calendar";
import { favoriteCartState } from "./cart-context";
import { favoriteShopContext } from "./context";
import { priceExample } from "./example-promo";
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
  return {
    currency,
    futureStartAt: projection?.future?.startAt ?? null,
    timeZone: projection?.future?.timeZone ?? null,
    currentUnavailable: !!projection?.current?.unavailable,
    futureUnavailable: !!projection?.future?.unavailable,
    favoriteProduct: favoriteProduct ?? null,
    product,
  };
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
  const receiving =
    settings.pickup && input.receiving !== "delivery" ? { mode: "pickup" as const } : exampleReceiving(settings);
  const deliveryContext = deliveryContextFor(receiving ? checkFulfillment(settings, receiving) : null);
  const config = env.storage.sql
    .exec<{ minimum: number | null; cashback: string | null }>(`SELECT
 (SELECT json_extract(value,'$.minimumMinor') FROM settings WHERE key='purchase_payment') AS minimum,
 (SELECT value FROM settings WHERE key='cashback_program') AS cashback`)
    .one();
  const minimumMinor = config.minimum ?? 0;
  const program = env.features.cashback && config.cashback ? cashbackProgram.parse(JSON.parse(config.cashback)) : null;
  const without = !!input.cashback?.withoutDiscounts && program?.status === "active" && !!program.published;
  const priced = priceExample(env.storage, cart, currency, now, {
    promotions: env.features.promotions,
    code: env.features.promotions ? input.code : undefined,
    personalRateBps: input.personalRateBps,
    without,
    delivery: deliveryContext,
    minimum: minimumMinor,
  });
  const quote =
    program?.status === "active" && program.published
      ? calculateCashback(
          priced,
          program.published,
          input.cashback?.balanceMinor ?? 0,
          {
            mode: input.cashback?.spend ? "spend" : "earn",
            amountMinor: input.cashback?.amountMinor ?? null,
            withoutDiscounts: without,
          },
          true,
        )
      : null;
  const deliveryMinor = deliveryContext.applicable ? (priced.delivery?.feeMinor ?? deliveryContext.feeMinor) : 0;
  const totalMinor = addMinor(subtractMinor(priced.totalMinor, quote?.spendMinor ?? 0), deliveryMinor ?? 0);
  return {
    cart: priced,
    quote,
    deliveryMinor,
    totalMinor,
    receiving: receiving?.mode ?? null,
    offersEnabled: env.features.promotions,
    canPickup: !!settings.pickup,
    canDeliver: !!settings.delivery,
    product: item,
    assignment,
    participates: eligible,
    currency,
    timeZone,
    terms,
  };
}
