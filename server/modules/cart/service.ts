import { cartTotals } from "../../../src/shared/cart-totals";
import type { Cart, CartCommandInput } from "../../../src/shared/contracts/cart";
import { ApiError } from "../../../src/shared/errors";
import { addMinor, multiplyMinor } from "../../../src/shared/money";
import type { CommandIdentity } from "../../middleware/idempotency";
import * as cashbackCart from "../cashback/cart-command";
import { priceCart } from "../cashback/cart-pricing";
import { decodeCashbackJson, encodeCashbackJson } from "../cashback/encoding";
import { parseSelection, rememberOrderedAddress } from "../fulfillment/service";
import { pricePromoCart } from "../promo/cart";
import { publicCartPromos } from "../promo/public-cart";
import { readCartState } from "./cart-state";
import { changePersonalSelection } from "./personal-selection";
import { type CartSource, savedQuote } from "./quote";
import { containsFavorite, persistCart, previousFavoritePrice, reconcileFavoritePrice } from "./read";

export { readCartState } from "./cart-state";

export { persistCart, readCart } from "./read";
export function removeOrderedLines(
  storage: DurableObjectStorage,
  customer: string,
  cart: Cart,
  storedReceiving: string | null,
) {
  const selection = parseSelection(storedReceiving);
  const next = { ...selection, time: null };
  if (next.receiving) {
    const receiving = next.receiving;
    if (receiving.mode === "delivery") {
      next.lastUsedAddress = receiving;
      next.savedAddresses = rememberOrderedAddress(selection.savedAddresses, receiving);
      if (next.savedAddresses !== selection.savedAddresses) next.addressesRevision = cart.revision + 1;
    }
  }
  // Keep the delivery address selected for the next order; pickup remains a per-order choice.
  next.receiving = next.receiving?.mode === "delivery" ? next.receiving : null;
  next.explicitMode = undefined;
  next.receivingUpdatedAt = 0;
  const extras = cartTotals(cart.lines.filter((line) => !line.available));
  storage.sql.exec(
    "UPDATE carts SET revision=?,lines=?,quote=?,receiving=?,updated_at=?,promo_code=NULL,promo_alternative=NULL,selected_personal_offer=NULL,cashback_selection=NULL WHERE customer=?",
    cart.revision + 1,
    JSON.stringify(extras.lines.map(({ variantId, quantity }) => ({ variantId, quantity }))),
    JSON.stringify(savedQuote({ ...cart, ...extras, review: undefined })),
    JSON.stringify(next),
    Date.now(),
    customer,
  );
}
export function changeCart(
  storage: DurableObjectStorage,
  customer: string,
  source: CartSource,
  input: CartCommandInput,
  identity: CommandIdentity,
  checkTopup?: (goal: string, variant: string, revision: number) => boolean,
): Cart {
  const result = storage.transactionSync(() => {
    const requested =
      "addItems" in input
        ? input.addItems.map(({ variantId }) => variantId)
        : "variantId" in input
          ? [input.variantId]
          : [];
    const current = readCartState(storage, customer, source, requested, identity);
    source = { ...source, minimumMinor: current.minimumMinor };
    if ("promoAction" in input && !source.promotions) throw new ApiError("FORBIDDEN", "Акции недоступны");
    cashbackCart.checkCashbackAccess(customer, source, input);
    if (current.previous) {
      if (current.fingerprint !== identity.fingerprint)
        throw new ApiError("IDEMPOTENCY_CONFLICT", "Ключ уже использован с другим запросом");
      return decodeCashbackJson<Cart>(current.previous);
    }
    const {
      cart,
      offered: [offered],
      changed,
      initial,
      codes,
      cashbackState: cash,
    } = current;
    const reprice = (value: Cart) => priceCart(storage, customer, source, value, codes, current.hasAutomatic, cash);
    const baseline = previousFavoritePrice(current, reprice);
    if (
      baseline &&
      (baseline.goodsMinor !== undefined ||
        containsFavorite(cart) ||
        JSON.stringify(baseline.state) !== JSON.stringify(cart.favoriteProduct))
    ) {
      const priced = reprice(cart);
      if (reconcileFavoritePrice(priced, baseline) && priced.review) {
        persistCart(storage, customer, priced);
        return new ApiError("VERSION_CONFLICT", "Корзина изменилась. Попробуйте ещё раз.", { cart: priced });
      }
    }
    if (cart.revision !== input.expectedRevision) {
      if (changed || initial) persistCart(storage, customer, cart);
      return new ApiError("VERSION_CONFLICT", "Корзина изменилась. Попробуйте ещё раз.", { cart: reprice(cart) });
    }
    if (
      "variantId" in input &&
      input.topup &&
      input.quantity > (cart.lines.find((line) => line.variantId === input.variantId)?.quantity ?? 0) &&
      !checkTopup?.(input.topup, input.variantId, cart.revision)
    )
      return new ApiError("VERSION_CONFLICT", "Подбор изменился. Обновите корзину.", { cart: reprice(cart) });
    let next = cart;
    if ("cashback" in input || "cashbackCompare" in input) {
      next = cashbackCart.changeCashbackCart(storage, customer, source, cart, cash, input, reprice, persistCart);
      if ("cashbackCompare" in input) return next;
    } else if ("personalOfferId" in input) {
      next = changePersonalSelection(storage, customer, source, cart, codes, input.personalOfferId, persistCart);
      cashbackCart.resetCashbackDiscountVariant(storage, customer, cash);
    } else if ("promoAction" in input) {
      const prior = reprice(cart);
      if ("code" in input) {
        if (input.publicOfferId) {
          const publicOffer = publicCartPromos(
            storage,
            customer,
            cart,
            source.now ?? Date.now(),
            input.publicOfferId,
          )[0];
          if (publicOffer?.offer.terms.code !== input.code || publicOffer.result.reason)
            throw new ApiError("VALIDATION", "Акция больше недоступна. Проверьте условия.", { cart: prior });
        }
        const candidate = pricePromoCart(
          storage,
          customer,
          customer.startsWith("telegram:"),
          cart,
          { code: input.code, alternative: codes.code, selectedPersonalId: codes.selectedPersonalId },
          source.now,
          current.hasAutomatic,
          source,
        );
        const reason = candidate.promo?.reason;
        if (
          (input.promoAction === "compare" || codes.alternative !== input.code || reason === "unknown") &&
          ["unknown", "expired", "disabled", "scheduled", "limit", "personal_limit", "purchase_used"].includes(
            reason ?? "",
          )
        )
          throw new ApiError("VALIDATION", "Промокод не применён", { promo: candidate.promo });
        if (input.promoAction === "compare")
          return {
            ...prior,
            promo: {
              ...prior.promo,
              alternative: {
                code: input.code,
                totalMinor: candidate.totalMinor,
                deliveryMinor: candidate.delivery?.feeMinor,
                reason,
                missingMinor: candidate.promo?.missingMinor,
                missingQuantity: candidate.promo?.missingQuantity,
              },
            },
          };
        if (
          codes.code &&
          codes.code !== input.code &&
          (input.comparedTotal !== candidate.totalMinor || input.comparedDeliveryMinor !== candidate.delivery?.feeMinor)
        )
          throw new ApiError("VERSION_CONFLICT", "Пересчитайте замену кода", { cart: prior });
      }
      if (input.promoAction === "remove") codes.code = null;
      else if ("code" in input) codes.code = input.code;
      cashbackCart.resetCashbackDiscountVariant(storage, customer, cash);
      codes.alternative = null;
      next = reprice({ ...cart, revision: cart.revision + 1 });
      persistCart(storage, customer, next);
      storage.sql.exec("UPDATE carts SET promo_code=?,promo_alternative=NULL WHERE customer=?", codes.code, customer);
    } else if ("addItems" in input) {
      if (!source.promotions) throw new ApiError("FORBIDDEN", "Акции недоступны");
      const lines = new Map(cart.lines.map((line) => [line.variantId, line]));
      for (const part of input.addItems) {
        const offered = current.offered.find(({ variantId }) => variantId === part.variantId);
        const quantity = (lines.get(part.variantId)?.quantity ?? 0) + part.quantity;
        if (!offered?.available || quantity > Math.min(999, offered.stock ?? 999))
          return new ApiError("STOCK_CHANGED", "Не хватает товара для акции", { cart: reprice(cart) });
        lines.set(part.variantId, { ...offered, quantity });
      }
      if (lines.size > 50) throw new ApiError("VALIDATION", "В корзине может быть до 50 разных фасовок");
      next = { ...cart, revision: cart.revision + 1, ...cartTotals([...lines.values()]) };
    } else if ("confirm" in input) {
      if (cart.review) next = { ...cart, revision: cart.revision + 1, review: undefined };
      next = cashbackCart.confirmCashbackAvailability(storage, customer, source, cash, next);
    } else {
      if (input.quantity > 0 && !offered?.available)
        return new ApiError("STOCK_CHANGED", "Товар больше недоступен", { cart: reprice(cart) });
      if (offered?.offer && input.quantity > 1) throw new ApiError("VALIDATION", "Предложение добавляется целиком");
      const quantity = Math.min(input.quantity, offered?.stock ?? 999);
      const index = cart.lines.findIndex((line) => line.variantId === input.variantId);
      if ((cart.lines[index]?.quantity ?? 0) !== quantity || input.quantity > quantity) {
        const lines = cart.lines.filter(
          (line) =>
            !offered?.offer ||
            !line.offer ||
            line.offer.applicationId !== offered.offer.applicationId ||
            line.variantId === input.variantId,
        );
        if (quantity && offered) {
          const updated = { ...offered, quantity };
          const currentIndex = lines.findIndex((line) => line.variantId === input.variantId);
          if (currentIndex === -1) lines.push(updated);
          else lines[currentIndex] = updated;
        } else if (index !== -1) lines.splice(index, 1);
        if (lines.length > 50) throw new ApiError("VALIDATION", "В корзине может быть до 50 разных фасовок");
        const totals = cartTotals(lines);
        let review = lines.length ? cart.review : undefined;
        if (offered && input.quantity > quantity) {
          const issues = new Map(review?.changes.map((issue) => [issue.variantId, issue]));
          issues.set(input.variantId, {
            ...issues.get(input.variantId),
            variantId: input.variantId,
            remaining: quantity,
          });
          review = {
            beforeMinor:
              review?.beforeMinor ??
              addMinor(totals.totalMinor, multiplyMinor(offered.priceMinor, input.quantity - quantity)),
            changes: [...issues.values()],
          };
        }
        next = { ...cart, revision: cart.revision + 1, ...totals, review };
      }
    }
    const shouldPersist =
      !("cashback" in input) &&
      !("promoAction" in input) &&
      !("personalOfferId" in input) &&
      (next !== cart || initial);
    next = reprice(next);
    if (shouldPersist || (next.favoriteProduct && next.revision !== cart.revision))
      persistCart(storage, customer, next);
    storage.sql.exec(
      "INSERT INTO idempotency(scope,key,fingerprint,response,created_at) VALUES(?,?,?,?,?)",
      `cart:${customer}`,
      identity.key,
      identity.fingerprint,
      encodeCashbackJson(next),
      Date.now(),
    );
    return next;
  });
  if (result instanceof ApiError) throw result;
  return result;
}
