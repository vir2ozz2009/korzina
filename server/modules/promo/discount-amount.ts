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

export function promoLabel(terms: PromoTerms, money: (amount: number) => string) {
  if (terms.delivery)
    return terms.kind === "code" ? `Бесплатная доставка по коду ${terms.code}` : "Бесплатная доставка от суммы";
  if (terms.group?.type === "gift") return `${terms.group.buy + terms.group.gift} по цене ${terms.group.buy}`;
  if (terms.group?.type === "bundle") return terms.name;
  if (terms.kind === "code") return `По промокоду ${terms.code}`;
  const purchase = terms.purchase;
  const label =
    purchase?.mode === "exact"
      ? purchase.number === 1
        ? "Первый заказ"
        : `Заказ №${purchase.number}`
      : purchase
        ? `С заказа №${purchase.number}`
        : terms.name;
  const discount = terms.discount;
  return discount.type === "fixed"
    ? `${label} · ${money(discount.value)}`
    : `${label} · ${discount.value / 100}%${discount.capMinor ? `, до ${money(discount.capMinor)}` : ""}`;
}
