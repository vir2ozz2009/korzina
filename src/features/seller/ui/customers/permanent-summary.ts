import type { PromoTerms } from "../../../../shared/contracts/promo";
import { formatMinor, fromBasisPoints } from "../../../../shared/money";
export function permanentSummary(terms: PromoTerms, currency?: string, scopeNames?: string[]) {
  const benefit =
    terms.discount.type === "percent"
      ? `${fromBasisPoints(terms.discount.value)}%`
      : currency
        ? formatMinor(terms.discount.value, currency)
        : "Скидка";
  return `${benefit} · ${terms.scope.type === "all" ? "все товары без скидки" : scopeNames?.join(", ") || "выбранные товары"} · ${terms.throughDate ? `до ${terms.throughDate}` : "без срока"}`;
}
