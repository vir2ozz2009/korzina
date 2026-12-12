import { expect, it } from "vitest";
import { cartTotals } from "../../../src/shared/cart-totals";
import type { Cart, CartLine } from "../../../src/shared/contracts/cart";
import { calculateCashback } from "./calculate";

const line = (variantId: string, priceMinor: number, quantity = 1): CartLine => ({
  image: null,
  variantId,
  productId: variantId,
  name: variantId,
  unit: "шт",
  priceMinor,
  quantity,
  stock: null,
  available: true,
});
const cart = (lines: CartLine[], currency = "RUB"): Cart => ({ revision: 0, currency, ...cartTotals(lines) });
const terms = { rateBps: 500, limitBps: 2000 };
it("КБ-03/04: смешанная корзина сохраняет акции, списание исключает начисление всего заказа", () => {
  const source = cart([{ ...line("sale", 50000), oldPriceMinor: 60000 }, line("regular", 100000)]);
  expect(calculateCashback(source, terms, 35000)).toMatchObject({
    eligibleMinor: 150000,
    maximumMinor: 30000,
    earnMinor: 7500,
    spendMinor: 0,
  });
  const quote = calculateCashback(source, terms, 35000, { mode: "spend", amountMinor: null, withoutDiscounts: false });
  expect(quote).toMatchObject({ spendMinor: 30000, earnMinor: 0 });
  expect(quote.units.map(({ spendMinor }) => spendMinor)).toEqual([20000, 10000]);
});
it("КБ-05: учитывает платные единицы группы и нулевые доли общей скидки", () => {
  const source = cart([line("group", 10000, 4)]);
  source.adjustments = [
    {
      kind: "promotion",
      sourceId: "gift",
      label: "2+1",
      amount: -10000,
      groups: { type: "gift", count: 1, possible: 1 },
      allocations: [
        {
          variantId: "group",
          amount: 10000,
          gifts: 1,
          units: [
            { quantity: 1, paidMinor: 0 },
            { quantity: 2, paidMinor: 10000 },
          ],
        },
      ],
    },
  ];
  source.totalMinor = 30000;
  const quote = calculateCashback(source, terms, 10000, { mode: "spend", amountMinor: null, withoutDiscounts: false });
  expect(quote).toMatchObject({ eligibleMinor: 30000, maximumMinor: 6000, spendMinor: 6000, earnMinor: 0 });
  expect(quote.units.map((unit) => unit.spendMinor)).toEqual([0, 2000, 2000, 2000]);
  expect(quote.units.map(({ eligible }) => eligible)).toEqual([false, true, true, true]);
  expect(quote.units.map(({ promotionGroup }) => promotionGroup)).toEqual([true, true, true, undefined]);
  const tiny = cart([line("a", 1), line("b", 100)]);
  tiny.adjustments = [
    {
      kind: "promotion",
      sourceId: "all",
      label: "Общая",
      amount: -1,
      allocations: [
        { variantId: "a", amount: 0 },
        { variantId: "b", amount: 1 },
      ],
    },
  ];
  tiny.totalMinor = 100;
  expect(calculateCashback(tiny, terms, 10000)).toMatchObject({ eligibleMinor: 100, maximumMinor: 0 });
});
it("КБ-07: целая валюта вверх для начисления, вниз для предела; дробный остаток сохраняется", () => {
  expect(calculateCashback(cart([line("a", 24020)]), terms, 19950).earnMinor).toBe(1300);
  expect(calculateCashback(cart([line("a", 100000)]), terms, 19950).maximumMinor).toBe(19950);
  expect(calculateCashback(cart([line("a", 6495)]), terms, 99999).maximumMinor).toBe(1200);
  expect(calculateCashback(cart([line("a", 24020)], "VND"), terms, 99999).earnMinor).toBe(1201);
});
it("КБ-06/07: стабильные доли дают исходные G/S/C, превышение и дробные minor отклонены", () => {
  const source = cart([line("a", 60000), line("b", 40000)]);
  const quote = calculateCashback(source, terms, 20000, { mode: "spend", amountMinor: 20000, withoutDiscounts: false });
  expect(quote.units.map(({ spendMinor }) => spendMinor)).toEqual([12000, 8000]);
  expect(quote.units.map(({ moneyMinor }) => moneyMinor)).toEqual([48000, 32000]);
  expect(() =>
    calculateCashback(source, terms, 20000, { mode: "spend", amountMinor: 20001, withoutDiscounts: false }),
  ).toThrow();
  expect(() =>
    calculateCashback(source, terms, 20000, { mode: "spend", amountMinor: 1.5, withoutDiscounts: false }),
  ).toThrow();
});

it("B1-CB-01/КБ-07: нулевая база не списывает, дробный остаток и VND после скидки не теряются", () => {
  const source = cart([line("a", 100000)]);
  source.adjustments = [
    {
      kind: "promotion",
      sourceId: "code",
      label: "10%",
      amount: -10000,
      allocations: [{ variantId: "a", amount: 10000 }],
    },
  ];
  source.totalMinor = 90000;
  expect(
    calculateCashback(source, terms, 17050, { mode: "spend", amountMinor: null, withoutDiscounts: false }),
  ).toMatchObject({ eligibleMinor: 90000, maximumMinor: 17050, spendMinor: 17050, earnMinor: 0 });
  expect(calculateCashback({ ...source, currency: "VND" }, terms, 99999).maximumMinor).toBe(18000);
  const free = cart([line("free", 0)]);
  expect(calculateCashback(free, terms, 35000)).toMatchObject({ eligibleMinor: 0, maximumMinor: 0, earnMinor: 0 });
  expect(() =>
    calculateCashback(free, terms, 35000, { mode: "spend", amountMinor: null, withoutDiscounts: false }),
  ).toThrow();
});
