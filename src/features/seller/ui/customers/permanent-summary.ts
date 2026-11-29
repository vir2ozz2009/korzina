import type { PromoTerms } from "../../../../shared/contracts/promo";
import { fromBasisPoints } from "../../../../shared/money";
export function permanentSummary(terms: PromoTerms) {
  const benefit = terms.discount.type === "percent" ? `${fromBasisPoints(terms.discount.value)}%` : "Скидка";
  return `${benefit} · ${terms.scope.type === "all" ? "все товары без скидки" : "выбранные товары"} · ${terms.throughDate ? `до ${terms.throughDate}` : "без срока"}`;
}
