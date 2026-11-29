import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { currencyDigits, percentageMinor, roundMinor } from "../../../src/shared/money";

export function discountAmount(terms: PromoTerms, base: number, currency: string) {
  const unit = 10 ** currencyDigits(currency);
  const discount = terms.discount;
  return Math.min(
    base,
    discount.type === "percent"
      ? Math.min(discount.capMinor ?? base, percentageMinor(base, discount.value, unit, "ceil"))
      : roundMinor(discount.value, unit, "ceil"),
  );
}
