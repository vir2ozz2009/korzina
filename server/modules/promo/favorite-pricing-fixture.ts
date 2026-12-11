import { cartTotals } from "../../../src/shared/cart-totals";
import type { CartLine } from "../../../src/shared/contracts/cart";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { type Candidate, calculatePromo } from "./calculate";

const choice = {
  activeProductId: "a",
  rateBps: 2000,
  programRevision: 2,
  choiceRevision: 3,
  nextChangeAt: null,
  currentProductId: "a",
  futureProductId: null,
};
export function line(id: string, priceMinor: number, quantity = 1, props: Partial<CartLine> = {}): CartLine {
  return {
    image: null,
    variantId: id,
    productId: id,
    name: id,
    unit: "шт.",
    quantity,
    priceMinor,
    stock: null,
    available: true,
    ...props,
  };
}
export function offer(id: string, terms: Partial<PromoTerms>): Candidate {
  return {
    id,
    revision: 1,
    status: "active",
    used: 0,
    personalUsed: 0,
    terms: {
      kind: "automatic",
      name: id,
      discount: { type: "percent", value: 1000 },
      scope: { type: "all" },
      confirmed: false,
      ...terms,
    },
  };
}
export function calc(
  lines: CartLine[],
  offers: Candidate[] = [],
  currency = "RUB",
  minimumMinor = 0,
  feeMinor: number | null = 0,
) {
  return calculatePromo(
    { revision: 0, currency, ...cartTotals(lines), favoriteProduct: choice },
    offers,
    { confirmed: true, completed: 0, exactUsed: false },
    (t) => t.name,
    "CODE",
    undefined,
    { applicable: true, feeMinor },
    undefined,
    minimumMinor,
  );
}
