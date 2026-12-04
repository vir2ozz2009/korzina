import type { Cart } from "../../../src/shared/contracts/cart";
import { ApiError } from "../../../src/shared/errors";
import { assess } from "../promo/calculate";
import { type PromoSelection, promoContext } from "../promo/cart";
import type { CartSource } from "./quote";

function validatePersonalSelection(
  storage: DurableObjectStorage,
  customer: string,
  source: CartSource,
  cart: Cart,
  codes: PromoSelection,
  selectedId: string | null,
) {
  if (!source.promotions || !customer.startsWith("telegram:"))
    throw new ApiError("FORBIDDEN", "Предложение недоступно");
  if (!selectedId) return;
  const context = promoContext(storage, customer, true, codes, source.now ?? Date.now());
  const selected = context.candidates.find(
    (offer) =>
      offer.id === selectedId &&
      offer.personal &&
      offer.personal.source !== "regular" &&
      offer.terms.kind === "automatic",
  );
  const eligibility =
    selected &&
    assess(
      selected,
      cart.lines.filter((line) => line.available && line.quantity > 0),
      context.buyer,
    );
  if (!selected || !eligibility || !("base" in eligibility) || !eligibility.base)
    throw new ApiError("VALIDATION", "Предложение недоступно");
}

export function changePersonalSelection(
  storage: DurableObjectStorage,
  customer: string,
  source: CartSource,
  cart: Cart,
  codes: PromoSelection,
  selectedId: string | null,
  persist: (storage: DurableObjectStorage, customer: string, cart: Cart) => void,
): Cart {
  validatePersonalSelection(storage, customer, source, cart, codes, selectedId);
  codes.selectedPersonalId = selectedId;
  const next = { ...cart, revision: cart.revision + 1 };
  persist(storage, customer, next);
  storage.sql.exec("UPDATE carts SET selected_personal_offer=? WHERE customer=?", selectedId, customer);
  return next;
}
