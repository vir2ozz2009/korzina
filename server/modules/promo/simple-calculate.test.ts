import { expect, it } from "vitest";
import { cartTotals } from "../../../src/shared/cart-totals";
import type { Cart, CartLine } from "../../../src/shared/contracts/cart";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { type Buyer, type Candidate, calculatePromo } from "./calculate";

const defaults: PromoTerms = {
  name: "Скидка",
  kind: "automatic",
  discount: { type: "percent", value: 1000 },
  scope: { type: "all" },
  confirmed: false,
};
const buyer: Buyer = { confirmed: false, completed: 0, exactUsed: false };
const line = (variantId: string, priceMinor: number, props: Partial<CartLine> = {}): CartLine => ({
  image: null,
  variantId,
  productId: variantId,
  name: variantId,
  unit: "1 шт.",
  quantity: 1,
  priceMinor,
  stock: null,
  available: true,
  ...props,
});
const cart = (lines: CartLine[], currency = "RUB"): Cart => ({ revision: 1, currency, ...cartTotals(lines) });
const offer = (id: string, terms: Partial<PromoTerms> = {}): Candidate => ({
  id,
  revision: 1,
  terms: { ...defaults, ...terms },
  status: "active",
  used: 0,
  personalUsed: 0,
});

it.each(["automatic", "code", "personal"])(
  "PROMO-SIMPLE К1–К4 · %s: одна база скидки, общий минимум и честный добор",
  (kind) => {
    const value: Candidate = {
      ...offer(kind, { kind: kind === "code" ? "code" : "automatic", code: kind === "code" ? "SIMPLE" : undefined }),
      ...(kind === "personal" && { personal: { goal: "next" as const, issuedAt: 1, expiresAt: null } }),
    };
    const calc = (lines: CartLine[], terms: Partial<PromoTerms> = {}) =>
      calculatePromo(
        cart(lines),
        [{ ...value, terms: { ...value.terms, ...terms } }],
        { ...buyer, confirmed: true },
        () => "Скидка",
        kind === "code" ? "SIMPLE" : undefined,
      );
    expect(calc([line("tomato", 8000, { oldPriceMinor: 10000 }), line("cheese", 50000)])).toMatchObject({
      totalMinor: 53000,
      adjustments: [{ amount: -5000, allocations: [{ variantId: "cheese", amount: 5000 }] }],
    });
    expect(calc([line("tomato", 8000, { oldPriceMinor: 10000 })]).adjustments).toEqual([]);
    const fixed: Partial<PromoTerms> = { discount: { type: "fixed", value: 20000 }, minimumMinor: 150000 };
    const regular = line("regular", 100000);
    const sale = line("sale", 80000, { oldPriceMinor: 100000 });
    expect(calc([regular, sale], fixed)).toMatchObject({ totalMinor: 160000, adjustments: [{ amount: -20000 }] });
    const below = calc([regular], fixed);
    expect(kind === "code" ? below.promo?.missingMinor : below.promo?.hint?.missingMinor).toBe(50000);
    expect(calc([regular, { ...sale, priceMinor: 50000 }], fixed)).toMatchObject({
      totalMinor: 130000,
      adjustments: [{ amount: -20000 }],
    });
    expect(calc([line("tiny", 10000), sale], { ...fixed, minimumMinor: 0 }).adjustments[0].amount).toBe(-10000);
    expect(calc([regular, sale], { ...fixed, scope: { type: "variants", ids: ["regular"] } }).adjustments).toEqual([]);
  },
);

it("PROMO-SIMPLE · минимум включает оплаченные единицы N+M и набора, скидка — только остаток", () => {
  const regular = line("regular", 50000);
  const grouped = line("grouped", 40000, { quantity: 3 });
  const order = offer("order", { kind: "code", code: "ORDER", minimumMinor: 130000 });
  const gift = offer("gift", {
    scope: { type: "variants", ids: ["grouped"] },
    group: { type: "gift", buy: 2, gift: 1 },
  });
  const calc = (group: Candidate, minimum = 130000) =>
    calculatePromo(
      cart([regular, grouped]),
      [group, { ...order, terms: { ...order.terms, minimumMinor: minimum } }],
      buyer,
      () => "",
      "ORDER",
    );
  expect(calc(gift)).toMatchObject({
    totalMinor: 125000,
    adjustments: [{ sourceId: "gift" }, { sourceId: "order", amount: -5000 }],
  });
  expect(calc(gift, 130001)).toMatchObject({
    adjustments: [{ sourceId: "gift" }],
    promo: { reason: "minimum", missingMinor: 1 },
  });
  const bundle = offer("bundle", {
    group: { type: "bundle", components: [{ variantId: "grouped", quantity: 3 }], priceMinor: 80000 },
  });
  expect(calc(bundle)).toMatchObject({
    totalMinor: 125000,
    adjustments: [{ sourceId: "bundle" }, { sourceId: "order", amount: -5000 }],
  });
});

it("PROMO-SIMPLE · минимум учитывает текущую цену любимого товара без второй скидки", () => {
  const source = {
    ...cart([line("favorite", 100000), line("regular", 50000)]),
    favoriteProduct: {
      activeProductId: "favorite",
      currentProductId: "favorite",
      futureProductId: null,
      rateBps: 2000,
      programRevision: 1,
      choiceRevision: 1,
      nextChangeAt: null,
    },
  };
  const code = offer("code", { kind: "code", code: "ORDER", minimumMinor: 130000 });
  const result = calculatePromo(source, [code], buyer, () => "", "ORDER");
  expect(result).toMatchObject({
    totalMinor: 125000,
    adjustments: [
      { kind: "favorite_product", amount: -20000 },
      { sourceId: "code", amount: -5000 },
    ],
  });
});
