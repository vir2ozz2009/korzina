import { expect, it } from "vitest";
import { cartTotals } from "../../../src/shared/cart-totals";
import type { Cart, CartLine } from "../../../src/shared/contracts/cart";
import type { Candidate } from "./calculate";
import { calculatePromo } from "./calculate";

const buyer = { confirmed: false, completed: 0, exactUsed: false };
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
const cart = (lines: CartLine[], currency = "VND"): Cart => ({ revision: 1, currency, ...cartTotals(lines) });
const offer = (id: string): Candidate => ({
  id,
  revision: 1,
  terms: {
    name: "Скидка",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    confirmed: false,
  },
  status: "active",
  used: 0,
  personalUsed: 0,
});

it("PROMO-SIMPLE · personal and public automatic offers use only ordinary-price lines", () => {
  const personal = { ...offer("personal"), personal: { goal: "next" as const, issuedAt: 1, expiresAt: null } };
  const mixed = cart([line("regular", 10000), line("discounted", 8000, { oldPriceMinor: 10000 })], "VND");
  const result = calculatePromo(
    mixed,
    [personal],
    { confirmed: true, completed: 0, exactUsed: false },
    () => "Личная скидка",
  );
  expect(result.adjustments[0]?.amount).toBe(-1000);
  const publicResult = calculatePromo(mixed, [offer("public")], buyer, () => "Акция");
  expect(publicResult.adjustments[0]?.amount).toBe(-1000);
});

it("13.1 breaks equal savings by public, permanent, then earliest-expiring personal offer", () => {
  const mk = (id: string, goal: "next" | "permanent", expiresAt: number | null, issuedAt: number) => ({
    ...offer(id),
    personal: { goal, expiresAt, issuedAt },
  });
  const source = cart([line("a", 100000)], "VND");
  const confirmed = { confirmed: true, completed: 0, exactUsed: false };
  const calc = (offers: Candidate[]) => calculatePromo(source, offers, confirmed, () => "").adjustments[0]?.sourceId;
  const once = mk("a", "next", 200, 1);
  const earlier = mk("z", "next", 100, 2);
  const constant = mk("y", "permanent", null, 3);
  const general = offer("zz");
  expect(calc([once, earlier])).toBe("z");
  expect(calc([once, earlier, constant])).toBe("y");
  expect(calc([once, constant, general])).toBe("zz");
});

it("13.1 buyer can select one personal automatic offer and return to the best offer", () => {
  const make = (id: string, percent: number): Candidate => ({
    ...offer(id),
    terms: { ...offer(id).terms, discount: { type: "percent", value: percent } },
    personal: { goal: "next", issuedAt: 1, expiresAt: null },
  });
  const candidates = [make("five", 500), make("ten", 1000)];
  const source = cart([line("a", 100000)]);
  const confirmed = { confirmed: true, completed: 0, exactUsed: false };
  const calc = (selected?: string) =>
    calculatePromo(source, candidates, confirmed, () => "", undefined, undefined, undefined, selected);
  expect(calc().totalMinor).toBe(90000);
  expect(calc("five").totalMinor).toBe(95000);
  expect(calc().adjustments[0]?.sourceId).toBe("ten");
});

it("13.1 unavailable selection falls back to the best and public can still win", () => {
  const make = (id: string, value: number, status: Candidate["status"] = "active"): Candidate => ({
    ...offer(id),
    status,
    terms: { ...offer(id).terms, discount: { type: "percent", value } },
    personal: { goal: "next", issuedAt: 1, expiresAt: null },
  });
  const source = cart([line("a", 100000)]);
  const confirmed = { confirmed: true, completed: 0, exactUsed: false };
  const price = (candidates: Candidate[], selected: string) =>
    calculatePromo(source, candidates, confirmed, () => "", undefined, undefined, undefined, selected);
  expect(price([make("disabled", 500, "disabled"), make("ten", 1000)], "disabled").totalMinor).toBe(90000);
  const publicOffer = {
    ...offer("public"),
    terms: { ...offer("public").terms, discount: { type: "percent" as const, value: 1500 } },
  };
  expect(price([make("five", 500), make("ten", 1000), publicOffer], "five").adjustments[0]?.sourceId).toBe("public");
});

it("13.1 equal public bundle and personal savings prefer the public bundle", () => {
  const personal: Candidate = {
    ...offer("personal"),
    terms: { ...offer("personal").terms, discount: { type: "percent", value: 5000 } },
    personal: { goal: "next", issuedAt: 1, expiresAt: null },
  };
  const publicBundle: Candidate = {
    ...offer("bundle"),
    terms: {
      ...offer("bundle").terms,
      discount: { type: "fixed", value: 0 },
      group: {
        type: "bundle",
        priceMinor: 100,
        components: [
          { variantId: "a", quantity: 1 },
          { variantId: "b", quantity: 1 },
        ],
      },
    },
  };
  const result = calculatePromo(
    cart([line("a", 100), line("b", 100)]),
    [personal, publicBundle],
    { confirmed: true, completed: 0, exactUsed: false },
    () => "",
  );
  expect(result.totalMinor).toBe(100);
  expect(result.adjustments[0]?.sourceId).toBe("bundle");
});
