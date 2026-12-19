import type { Cart } from "../../../src/shared/contracts/cart";
import { defaultShopTimeZone } from "../../../src/shared/datetime";
import { addMinor } from "../../../src/shared/money";
import type { TopupPricing } from "../../../src/shared/promo/hint-source";
import { acceptsCheckout, type ShopEnv } from "../../shop/env";
import { readCart } from "../cart/service";
import { pauseStatus } from "../fulfillment/pause";
import { checkFulfillment } from "../fulfillment/service";
import { deliveryContextFor, orderMinimumBase } from "../promo/delivery-calculation";
import { contextFor } from "./quote-context";
import { topupGoal } from "./topup-goal";

type Shop = ShopEnv["Bindings"];

export function purchaseSummary(
  env: Shop,
  subject: string,
  capture?: (cart: Cart, pricing: TopupPricing | undefined, goal: ReturnType<typeof topupGoal>) => void,
  inTransaction = false,
) {
  const { settings, selection, paymentSettings } = contextFor(env, subject);
  const { acceptingOrders, closedMessage, unavailable } = pauseStatus(
    settings,
    env.timeZone ?? defaultShopTimeZone,
    Date.now(),
  );
  const pricingReceiving =
    selection.receiving ?? (selection.effectiveMode === "delivery" ? { mode: "delivery" as const, address: "" } : null);
  const availability = pricingReceiving ? checkFulfillment(settings, pricingReceiving) : null;
  let pricing: TopupPricing | undefined;
  const cart = readCart(
    env.storage,
    subject,
    {
      id: env.shop.id,
      mediaOrigin: env.media.MEDIA_PUBLIC_URL,
      madeToOrder: env.features.madeToOrder,
      promotions: env.features.promotions,
      cashback: env.features.cashback,
      favoriteProduct: env.features.favoriteProduct,
      favoriteProductReset: env.favoriteProductReset,
      minimumMinor: paymentSettings.minimumMinor,
      maps: env.features.maps,
      timeZone: env.timeZone,
      deliveryContext: deliveryContextFor(availability, !!unavailable.delivery),
      ...(capture && {
        captureTopupPricing: (value) => {
          pricing = value;
        },
      }),
    },
    inTransaction,
  );
  const deliveryMinor =
    availability?.available &&
    availability.mode === "delivery" &&
    availability.payee === "shop" &&
    !unavailable.delivery
      ? (cart.delivery?.feeMinor ?? availability.feeMinor ?? 0)
      : 0;
  if (capture) {
    const chosen = selection.receiving;
    const available =
      !!chosen &&
      !!availability?.available &&
      !unavailable[chosen.mode] &&
      acceptingOrders &&
      acceptsCheckout(env) &&
      !cart.cashbackUnavailable &&
      !cart.lines.some((line) => line.offer && !line.available);
    capture(
      cart,
      pricing,
      topupGoal(cart, paymentSettings.minimumMinor, chosen, available, env.features.promotions, pricing),
    );
  }
  return {
    revision: cart.revision,
    hint: cart.promo?.hint,
    currency: cart.currency,
    itemsMinor: cart.totalMinor,
    hasItems: cart.lines.some((line) => line.available && line.quantity > 0),
    deliveryMinor,
    totalMinor: addMinor(cart.totalMinor, deliveryMinor),
    minimumMinor: paymentSettings.minimumMinor,
    shortMinor: Math.max(0, paymentSettings.minimumMinor - orderMinimumBase(cart)),
    acceptingOrders: acceptingOrders && acceptsCheckout(env),
    closedMessage,
    unavailable,
    availability,
    method: selection.effectiveMode,
    paymentSettings,
  };
}
