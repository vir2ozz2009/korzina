import { currencyDigits, percentageMinor, roundMinor, subtractMinor } from "../../../src/shared/money";

export function favoriteUnitPrice(baseMinor: number, rateBps: number, currency: string) {
  const unit = 10 ** currencyDigits(currency);
  const minorDiscount = percentageMinor(baseMinor, rateBps, 1, "ceil");
  const discount =
    minorDiscount > roundMinor(baseMinor, unit, "floor") ? baseMinor : roundMinor(minorDiscount, unit, "ceil");
  return subtractMinor(baseMinor, discount);
}
