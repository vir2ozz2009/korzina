import type { PromoTerms } from "../../../../shared/contracts/promo";
import { fromBasisPoints, minorInput } from "../../../../shared/money";
import type { PromoCatalog } from "./api";
export type Terms = {
  name: string;
  kind: "automatic" | "code";
  code: string;
  type: "percent" | "fixed" | "delivery";
  amount: string;
  minimum: string;
  quantity: string;
  cap: string;
  scope: string;
  selected: string[];
  parts: Record<string, string>;
  purchase: string;
  purchaseNumber: string;
  confirmed: boolean;
  publicInCart: boolean;
  from: string;
  through: string;
  total: string;
  personal: string;
  buy: string;
  groupLimit: string;
  recipient: string;
};

export function sentenceTerms(terms: PromoTerms, currency: string, catalog?: PromoCatalog): Terms {
  const money = (n: number | undefined) => (!n ? "" : minorInput(n, currency));
  const names =
    terms.scope.type === "all"
      ? []
      : terms.scope.ids.map((id) =>
          terms.scope.type === "categories"
            ? (catalog?.categories.find((c) => c.id === id)?.name ?? "Категория")
            : terms.scope.type === "products"
              ? (catalog?.variants.find((v) => v.productId === id)?.productName ?? "Товар")
              : (catalog?.variants
                  .filter((v) => v.id === id)
                  .map((v) => [v.productName, v.name].filter(Boolean).join(" · "))[0] ?? "Фасовка"),
        );
  if (terms.group?.type === "bundle")
    for (const part of terms.group.components) {
      const v = catalog?.variants.find((v) => v.id === part.variantId);
      names.push(v ? [v.productName, v.name].filter(Boolean).join(" · ") : "Недоступная фасовка");
    }
  return {
    name: terms.name,
    kind: terms.kind,
    code: terms.code ?? "",
    type: terms.delivery ? "delivery" : terms.discount.type,
    amount:
      terms.group?.type === "gift"
        ? String(terms.group.gift)
        : terms.group?.type === "bundle"
          ? money(terms.group.priceMinor)
          : terms.discount.type === "percent"
            ? String(fromBasisPoints(terms.discount.value))
            : money(terms.discount.value),
    minimum: terms.minimumMinor ? money(terms.minimumMinor) : "",
    quantity: terms.minimumQuantity ? String(terms.minimumQuantity) : "",
    cap: terms.discount.type === "percent" ? money(terms.discount.capMinor) : "",
    scope:
      terms.group?.type === "bundle"
        ? "Фасовки"
        : { all: "Все", products: "Товары", variants: "Фасовки", categories: "Категории" }[terms.scope.type],
    selected: names,
    parts: {},
    purchase: terms.purchase?.mode === "exact" && terms.purchase.number === 1 ? "first" : (terms.purchase?.mode ?? ""),
    purchaseNumber: String(terms.purchase?.number ?? 2),
    confirmed: terms.confirmed,
    publicInCart: !!terms.publicInCart,
    from: terms.fromDate ?? "",
    through: terms.throughDate ?? "",
    total: terms.totalLimit ? String(terms.totalLimit) : "",
    personal: terms.personalLimit ? String(terms.personalLimit) : "",
    buy: terms.group?.type === "gift" ? String(terms.group.buy) : "",
    groupLimit: terms.group?.limit ? String(terms.group.limit) : "",
    recipient: "",
  };
}
