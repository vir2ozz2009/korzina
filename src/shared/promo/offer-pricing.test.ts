import { expect, it } from "vitest";
import { cartTotals } from "../cart-totals";
import type { CartLine } from "../contracts/cart";
import { type Candidate, calculatePromo } from "./calculate";

const ordinary: CartLine = {
  variantId: "sku",
  productId: "cake",
  name: "Набор",
  unit: "1 шт.",
  image: null,
  quantity: 1,
  priceMinor: 100000,
  stock: 10,
  available: true,
};
const offer: CartLine = {
  ...ordinary,
  variantId: "offer:one",
  quantity: 1,
  priceMinor: 320000,
  stock: null,
  offer: { applicationId: "app", offerId: "one", description: "Торт" },
};
const buyer = { confirmed: true, completed: 0, exactUsed: false };
const candidate: Candidate = {
  id: "discount",
  revision: 1,
  status: "active",
  used: 0,
  personalUsed: 0,
  terms: {
    name: "Скидка",
    kind: "automatic",
    scope: { type: "all" },
    confirmed: false,
    discount: { type: "percent", value: 1000 },
  },
};
function price(lines: CartLine[], candidates: Candidate[], code?: string) {
  return calculatePromo(
    { revision: 1, currency: "RUB", ...cartTotals(lines) },
    candidates,
    buyer,
    () => "Скидка",
    code,
    undefined,
    { applicable: true, feeMinor: 20000 },
  );
}
it("А-07: предложение не получает скидку и не участвует в её пороге", () => {
  const cart = price([ordinary, offer], [candidate]);
  expect(cart.totalMinor).toBe(410000);
  expect(cart.lines.find((line) => line.offer)?.priceMinor).toBe(320000);
  expect(cart.adjustments.flatMap((a) => a.allocations ?? []).map((a) => a.variantId)).toEqual(["sku"]);
  const code: Candidate = {
    ...candidate,
    id: "code",
    terms: { ...candidate.terms, kind: "code", code: "CAKE", minimumMinor: 500000 },
  };
  const below = price([ordinary, offer], [code], "CAKE");
  expect(below.totalMinor).toBe(420000);
  expect(below.promo).toMatchObject({ reason: "minimum", missingMinor: 400000 });
  expect(price([offer], [candidate]).totalMinor).toBe(320000);
});
it("А-07: группы/любимый товар не расходуют предложение, доставка использует полную цену", () => {
  const gift: Candidate = {
    ...candidate,
    terms: { ...candidate.terms, scope: { type: "products", ids: ["cake"] }, group: { type: "gift", buy: 1, gift: 1 } },
  };
  const mixed = price([ordinary, offer], [gift]);
  expect(mixed.totalMinor).toBe(420000);
  const delivery: Candidate = { ...candidate, terms: { ...candidate.terms, delivery: true, minimumMinor: 300000 } };
  expect(price([offer], [delivery]).delivery?.feeMinor).toBe(0);
  const cart = {
    revision: 1,
    currency: "RUB",
    ...cartTotals([offer]),
    favoriteProduct: {
      activeProductId: "cake",
      currentProductId: "cake",
      futureProductId: null,
      rateBps: 5000,
      programRevision: 1,
      choiceRevision: 1,
      nextChangeAt: null,
    },
  };
  expect(calculatePromo(cart, [], buyer, () => "Любимый").totalMinor).toBe(320000);
});
