import { savedCompositionConditions } from "../../../src/shared/composition-conditions";
import type { PurchaseQuote, QuoteResponse } from "../../../src/shared/contracts/checkout";
import type { RegularProgram, RegularSelection } from "../../../src/shared/contracts/regular-orders";
import { defaultShopTimeZone } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import { addMinor, multiplyMinor } from "../../../src/shared/money";
import { isTimeAvailable, timeChangedMessage } from "../../../src/shared/receiving-hours";
import { acceptsCheckout, type ShopEnv } from "../../shop/env";
import { readCart } from "../cart/service";
import { decodeCashbackJson, encodeCashbackJson } from "../cashback/encoding";
import { readAvailability } from "../fulfillment/availability";
import { pauseStatus } from "../fulfillment/pause";
import { checkFulfillment, parseSelection, requireFulfillment } from "../fulfillment/service";
import { deliveryContextFor, orderMinimumBase } from "../promo/delivery-calculation";
import { contextFor } from "./quote-context";

type Shop = ShopEnv["Bindings"];
const quoteLifetime = 15 * 60_000;
export function purchaseSummary(env: Shop, subject: string) {
  const { settings, selection, paymentSettings } = contextFor(env, subject);
  const { acceptingOrders, closedMessage, unavailable } = pauseStatus(
    settings,
    env.timeZone ?? defaultShopTimeZone,
    Date.now(),
  );
  const pricingReceiving =
    selection.receiving ?? (selection.effectiveMode === "delivery" ? { mode: "delivery" as const, address: "" } : null);
  const availability = pricingReceiving ? checkFulfillment(settings, pricingReceiving) : null;
  const cart = readCart(env.storage, subject, {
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
  });
  const deliveryMinor =
    availability?.available &&
    availability.mode === "delivery" &&
    availability.payee === "shop" &&
    !unavailable.delivery
      ? (cart.delivery?.feeMinor ?? availability.feeMinor ?? 0)
      : 0;
  return {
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

export function purchaseDraft(
  env: Shop,
  subject: string,
  kind: "guest" | "telegram",
  now: number,
  checkTime: boolean,
  inTransaction = false,
  requireContact = true,
) {
  const storage = env.storage;
  const context = contextFor(env, subject);
  const {
    settings,
    paymentSettings,
    selection: { receiving, time },
  } = context;
  const { closedMessage, unavailable } = pauseStatus(settings, env.timeZone ?? defaultShopTimeZone, now);
  if (!acceptsCheckout(env)) throw new ApiError("SHOP_CLOSED", "Магазин временно не принимает заказы");
  if (closedMessage) throw new ApiError("SHOP_CLOSED", closedMessage);
  const intent = parseSelection(context.receiving).explicitMode;
  const pause = intent ? unavailable[intent] : receiving && unavailable[receiving.mode];
  if (pause) throw new ApiError("SHOP_CLOSED", pause);
  const cart = readCart(
    storage,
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
      deliveryContext: deliveryContextFor(
        receiving ? checkFulfillment(settings, receiving) : null,
        !!unavailable.delivery,
      ),
      now,
    },
    inTransaction,
  );
  if (cart.lines.some((line) => line.offer && !line.available))
    throw new ApiError("QUOTE_CHANGED", "Предложение изменилось. Откройте чат");
  if (cart.cashbackUnavailable) throw new ApiError("VALIDATION", "Выберите вариант без списания кэшбэка в корзине");
  if (!receiving) throw new ApiError("VALIDATION", "Укажите способ получения");
  const fulfillment = requireFulfillment(settings, receiving, true);
  if (!fulfillment.available) throw new ApiError("VALIDATION", "Уточните получение");
  if (checkTime) {
    const availability = readAvailability(storage, receiving.mode, now);
    if (!isTimeAvailable(availability.mode, availability.days, time))
      throw new ApiError("SLOT_TAKEN", time ? timeChangedMessage : "Выберите доступное время получения");
  }
  if (requireContact && !context.phone && kind !== "telegram")
    throw new ApiError("VALIDATION", "Войдите или укажите номер телефона");
  const savings = new Map<string, number>();
  for (const part of cart.adjustments.flatMap((item) => item.allocations ?? []))
    savings.set(part.variantId, addMinor(savings.get(part.variantId) ?? 0, part.amount));
  const lines = cart.lines
    .filter((line) => line.available && line.quantity > 0)
    .map(({ variantId, productId, name, unit, quantity, priceMinor, oldPriceMinor, image, offer }) => {
      const totalSavingsMinor = savings.get(variantId) ?? 0;
      const promoSavingsMinor = cart.adjustments
        .filter((part) => part.kind !== "cashback")
        .flatMap((part) => part.allocations ?? [])
        .filter((part) => part.variantId === variantId)
        .reduce((sum, part) => addMinor(sum, part.amount), 0);
      return {
        ...(offer && { offer, lineId: variantId }),
        variantId,
        productId,
        name,
        unit,
        quantity,
        priceMinor,
        ...(oldPriceMinor && oldPriceMinor > priceMinor ? { oldPriceMinor } : {}),
        image,
        ...(promoSavingsMinor ? { promoSavingsMinor } : {}),
        totalMinor: multiplyMinor(quantity, priceMinor) - totalSavingsMinor,
      };
    });
  if (!lines.length || !cart.currency) throw new ApiError("VALIDATION", "Корзина пуста");
  const beforeDiscount = cart.itemsMinor ?? cart.totalMinor;
  const itemsMinor = cart.totalMinor;
  const minimumBase = orderMinimumBase(cart);
  if (minimumBase < paymentSettings.minimumMinor)
    throw new ApiError("MIN_ORDER_SUM", "Добавьте товары до минимальной суммы", {
      itemsMinor: minimumBase,
      minimumMinor: paymentSettings.minimumMinor,
    });
  const deliveryMinor =
    fulfillment.mode === "delivery" && fulfillment.payee === "shop"
      ? (cart.delivery?.feeMinor ?? fulfillment.feeMinor ?? 0)
      : 0;
  const totalMinor = addMinor(itemsMinor, deliveryMinor);
  const free =
    totalMinor === 0 &&
    cart.adjustments.some(
      (item) => item.kind === "promotion" || item.kind === "favorite_product" || item.kind === "cashback",
    );
  if (!free && !paymentSettings.methods.length)
    throw new ApiError("PAYMENT_METHOD_UNAVAILABLE", "Оплата пока недоступна");
  const program: RegularProgram | null = context.regular_program ? JSON.parse(context.regular_program) : null;
  const selected: RegularSelection | undefined = context.regular_selection
    ? JSON.parse(context.regular_selection)
    : undefined;
  if (
    selected &&
    (!program?.active ||
      !env.regularTelegram ||
      selected.programVersion !== program.version ||
      selected.expectedVersion !== (context.regular_version ?? 0))
  )
    throw new ApiError("QUOTE_CHANGED", "Условия регулярного заказа изменились. Подтвердите обычный заказ");
  const regularSelection = selected;
  const snapshot: PurchaseQuote = {
    ...(regularSelection && { regularSelection }),
    ...((regularSelection || cart.adjustments.some((item) => item.source === "regular")) && { regular: true }),
    ...(cart.cashback?.status === "active" &&
      cart.cashback.units.length && {
        cashback: {
          programRevision: cart.cashback.programRevision,
          rateBps: cart.cashback.rateBps,
          limitBps: cart.cashback.limitBps,
          mode: cart.cashback.spendMinor > 0 ? ("spend" as const) : ("earn" as const),
          spendMinor: cart.cashback.spendMinor,
          earnMinor: cart.cashback.earnMinor,
          units: cart.cashback.units,
        },
      }),
    ...(cart.favoriteProduct && { favoriteProduct: cart.favoriteProduct }),
    revision: cart.revision,
    currency: cart.currency,
    lines,
    ...(cart.adjustments.length ? { adjustments: cart.adjustments } : {}),
    itemsMinor,
    ...(cart.adjustments.length ? { itemsBeforeDiscountMinor: beforeDiscount } : {}),
    deliveryMinor,
    ...(cart.delivery?.benefit && { deliveryBenefit: cart.delivery.benefit }),
    totalMinor,
    receiving,
    fulfillment,
    time,
    phone: context.phone,
    telegramLinked: kind === "telegram",
    minimumMinor: paymentSettings.minimumMinor,
    compositionConditions: savedCompositionConditions({
      minimumMinor: paymentSettings.minimumMinor,
      deliveryBenefit: cart.delivery?.benefit,
      adjustments: cart.adjustments,
    }),
    paymentSettings: free ? { minimumMinor: paymentSettings.minimumMinor, methods: ["cash"] } : paymentSettings,
  };
  return { snapshot, cart, storedReceiving: context.receiving, customerName: context.buyer_name };
}

export function createQuote(env: Shop, subject: string, kind: "guest" | "telegram", now = Date.now()): QuoteResponse {
  const { snapshot } = purchaseDraft(env, subject, kind, now, true, false, false);
  const quoteRevision = crypto.randomUUID();
  const expiresAt = now + quoteLifetime;
  env.storage.sql.exec(
    "INSERT INTO checkout_quotes(id,customer,snapshot,expires_at) VALUES(?,?,?,?)",
    quoteRevision,
    subject,
    encodeCashbackJson(snapshot),
    expiresAt,
  );
  return { ...snapshot, quoteRevision, expiresAt };
}

export function loadQuote(storage: DurableObjectStorage, subject: string, quoteRevision: string, now: number) {
  const row = storage.sql
    .exec<{ snapshot: string }>(
      "SELECT snapshot FROM checkout_quotes WHERE id=? AND customer=? AND expires_at>?",
      quoteRevision,
      subject,
      now,
    )
    .toArray()[0];
  if (!row) throw new ApiError("QUOTE_CHANGED", "Срок расчёта истёк. Проверьте оплату ещё раз.");
  return decodeCashbackJson<PurchaseQuote>(row.snapshot);
}
