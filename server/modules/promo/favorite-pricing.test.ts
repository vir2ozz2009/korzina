import { expect, it } from "vitest";
import { cartTotals } from "../../../src/shared/cart-totals";
import { retainedPromos } from "../../../src/shared/retained-order-promos";
import { calculateCashback } from "../cashback/calculate";
import { decodeCashbackJson, encodeCashbackJson } from "../cashback/encoding";
import { calculatePromo } from "./calculate";
import { orderMinimumBase } from "./delivery-calculation";
import { calc, line, offer } from "./favorite-pricing-fixture";

it("ЛТ-02/08/17 применяет процент к каждой фасовке от обычной цены с округлением вверх, акция выигрывает равенство", () => {
  expect(calc([line("a", 100000), line("b", 100000, 1, { productId: "a" })], [], "VND").totalMinor).toBe(160000);
  for (const sale of [75000, 80000])
    expect(calc([line("a", sale, 1, { oldPriceMinor: 100000 })], [], "VND").adjustments).toEqual([]);
  expect(calc([line("a", 90000, 1, { oldPriceMinor: 100000 })], [], "VND")).toMatchObject({
    totalMinor: 80000,
    adjustments: [{ kind: "favorite_product", amount: -10000, rateBps: 2000 }],
  });
  expect(calc([line("a", 10050, 2)])).toMatchObject({
    totalMinor: 15900,
    adjustments: [{ allocations: [{ units: [{ quantity: 2, paidMinor: 7950 }] }] }],
  });
});
it("ЛТ-09/11/12 рассчитывает конкурирующую автоматику, код и кэшбэк на незанятые единицы", () => {
  for (const [rate, expected] of [
    [1000, 80000],
    [3000, 70000],
  ])
    expect(calc([line("a", 100000)], [offer("auto", { discount: { type: "percent", value: rate } })]).totalMinor).toBe(
      expected,
    );
  const lines = [line("a", 100000), line("b", 100000)];
  const priced = calc(lines, [offer("code", { kind: "code", code: "CODE" })]);
  expect(priced.totalMinor).toBe(170000);
  expect(calculateCashback(priced, { rateBps: 500, limitBps: 2000 }, 20000).earnMinor).toBe(8500);
  const spend = calculateCashback(calc(lines), { rateBps: 500, limitBps: 2000 }, 20000, {
    mode: "spend",
    amountMinor: null,
    withoutDiscounts: false,
  });
  expect(spend).toMatchObject({ maximumMinor: 20000, spendMinor: 20000, earnMinor: 0 });
  expect(spend.units.map((u) => u.moneyMinor)).toEqual([80000, 80000]);
});
it("ЛТ-10/17 оставляет полные платные и подарочные единицы группе, учитывает доставку и минимум после позиций", () => {
  const gift = offer("gift", { group: { type: "gift", buy: 2, gift: 1 } });
  expect(calc([line("a", 10000, 3)], [gift]).totalMinor).toBe(20000);
  expect(calc([line("a", 10000, 4)], [gift])).toMatchObject({ totalMinor: 28000 });
  const free = offer("free", { delivery: true, minimumMinor: 23000 });
  expect(calc([line("a", 10000, 3)], [gift, free], "RUB", 0, 10000)).toMatchObject({
    totalMinor: 24000,
    delivery: { feeMinor: 0 },
  });
  expect(calc([line("a", 10000, 3)], [gift], "RUB", 23000)).toMatchObject({ totalMinor: 24000 });
  expect(calc([line("a", 10000, 3)], [gift, free], "RUB", 0, null)).toMatchObject({
    totalMinor: 20000,
    delivery: { feeMinor: null },
  });
});

it("unit allocations distinguish the regular base, actual savings, and spendable remainder on a mixed SKU", () => {
  const sale = calc([line("a", 90000, 1, { oldPriceMinor: 100000 })], [], "VND");
  expect(sale.adjustments[0].allocations?.[0]).toMatchObject({
    baseMinor: 100000,
    units: [{ quantity: 1, paidMinor: 80000 }],
  });
  const shared = calc([line("a", 10000, 3)], [offer("auto", { discount: { type: "fixed", value: 3000 } })]);
  expect(shared).toMatchObject({ totalMinor: 23000 });
  expect(
    calculateCashback(shared, { rateBps: 500, limitBps: 2000 }, 20000).units.map((u) => [u.goodsMinor, u.eligible]),
  ).toEqual([
    [8000, false],
    [8000, false],
    [7000, false],
  ]);
});

it("П-07 сильный обычный код и личная автоматика не вытесняют любимую на той же единице", () => {
  const code = offer("code", { kind: "code", code: "CODE", discount: { type: "percent", value: 9000 } });
  const personal = {
    ...offer("personal", { discount: { type: "percent", value: 9000 } }),
    personal: { goal: "permanent" as const, issuedAt: 0, expiresAt: null },
  };
  for (const candidate of [code, personal]) {
    expect(calc([line("a", 10000)], [candidate]).totalMinor).toBe(8000);
    expect(calc([line("a", 10000), line("b", 10000)], [candidate]).totalMinor).toBe(9000);
  }
});

it("50×999 eligible units with distinct SKU prices keep the exact favorable offer and per-SKU shares", () => {
  const lines = Array.from({ length: 50 }, (_, i) => line(String(i), 100000 + i * 1000, 999, { productId: "a" }));
  const large = calc(lines, [offer("auto", { discount: { type: "percent", value: 3000 } })]);
  expect(large.totalMinor).toBe(lines.reduce((sum, l) => sum + l.priceMinor * 999 * 0.7, 0));
  expect(large.adjustments.map((a) => a.sourceId)).toEqual(["auto"]);
  const favorite = calc(lines, [offer("auto", { discount: { type: "percent", value: 1000 } })]);
  expect(favorite.totalMinor).toBe(lines.reduce((sum, l) => sum + l.priceMinor * 999 * 0.8, 0));
  expect(favorite.adjustments[0].allocations).toHaveLength(50);
});

it("выбирает ограниченные подарки по дополнительной выгоде относительно любимой цены", () => {
  const gift = offer("gift", { group: { type: "gift", buy: 1, gift: 1, limit: 8 } });
  const lines = Array.from({ length: 16 }, (_, i) => line(String(i), 10000, 2, { productId: i < 8 ? "a" : "other" }));
  const start = performance.now();
  const result = calc(lines, [gift]);
  expect(result.totalMinor).toBe(208000);
  expect(
    result.adjustments
      .find((p) => p.groups)
      ?.allocations?.map((p) => Number(p.variantId))
      .sort((a, b) => a - b),
  ).toEqual([8, 9, 10, 11, 12, 13, 14, 15]);
  expect(performance.now() - start).toBeLessThan(500);
});

it("после удаления сохраняет фактические денежные доли смешанной строки по тому же порядку, что у кэшбэка", () => {
  const mixed = calc([line("a", 10000, 4)], [offer("gift", { group: { type: "gift", buy: 2, gift: 1 } })]);
  const l = { ...mixed.lines[0], totalMinor: 28000 };
  const retained = [...retainedPromos({ adjustments: mixed.adjustments }, l, 2).values()];
  expect(retained.map((p) => p.units)).toEqual([[{ quantity: 2, paidMinor: 10000 }], []]);
  const units = calculateCashback(mixed, { rateBps: 500, limitBps: 2000 }, 0).units;
  const packed = decodeCashbackJson<{ units: typeof units }>(encodeCashbackJson({ units }));
  expect(packed.units[3]).toMatchObject({ favoriteProduct: true, goodsMinor: 8000, eligible: false });
  const stronger = calc(
    [line("a", 10000, 4)],
    [offer("bundle", { group: { type: "bundle", priceMinor: 1000, components: [{ variantId: "a", quantity: 2 }] } })],
  );
  const one = [...retainedPromos({ adjustments: stronger.adjustments }, l, 1).values()];
  expect(one.map((p) => p.units)).toEqual([[], [{ quantity: 1, paidMinor: 8000 }]]);
});

it("сохраняет введённый действующий код и объяснение, если его опередила общая автоскидка", () => {
  const lines = [line("a", 100000), line("other", 100000)];
  const auto = offer("auto", { discount: { type: "percent", value: 3000 } }),
    code = offer("code", { kind: "code", code: "CODE" });
  expect(calc(lines, [auto, code])).toMatchObject({
    totalMinor: 140000,
    promo: { code: "CODE", offerType: "discount", reason: "better_automatic" },
    adjustments: [{ sourceId: "auto" }],
  });
  expect(calc([lines[0]], [code])).toMatchObject({ promo: { code: "CODE", reason: "regular_price" } });
});

it("A5 §2 сохраняет продажные цены и доли старых комбинаций, любимая занимает только остаток", () => {
  const gift = offer("gift", { group: { type: "gift", buy: 2, gift: 1 } });
  const lines = [line("a", 9000, 3, { oldPriceMinor: 10000 })];
  const group = calc(lines, [gift]);
  const previous = calculatePromo(
    { revision: 0, currency: "RUB", ...cartTotals(lines) },
    [gift],
    { confirmed: true, completed: 0, exactUsed: false },
    (t) => t.name,
  );
  expect(group.totalMinor).toBe(18000);
  expect(group.adjustments).toEqual(previous.adjustments);
  expect(calculateCashback(group, { rateBps: 500, limitBps: 2000 }, 0).units.map((u) => u.goodsMinor)).toEqual([
    0, 9000, 9000,
  ]);
  const mixed = calc([line("a", 9000, 4, { oldPriceMinor: 10000 })], [gift]);
  expect(mixed).toMatchObject({
    totalMinor: 26000,
    adjustments: [
      { amount: -9000 },
      {
        kind: "favorite_product",
        amount: -1000,
        allocations: [{ baseMinor: 10000, units: [{ quantity: 1, paidMinor: 8000 }] }],
      },
    ],
  });
  const auto = offer("auto", { discount: { type: "percent", value: 3000 } });
  expect(calc([line("a", 9000, 1, { oldPriceMinor: 10000 })], [auto])).toMatchObject({
    totalMinor: 8000,
    adjustments: [{ kind: "favorite_product" }],
  });
});

it("набор сохраняет вес акционных фасовок и оплату компонентов прежнего варианта", () => {
  const bundle = offer("bundle", {
    group: {
      type: "bundle",
      priceMinor: 12000,
      components: [
        { variantId: "a", quantity: 1 },
        { variantId: "b", quantity: 1 },
      ],
    },
  });
  const shared = calc([line("a", 5000, 1, { oldPriceMinor: 30000 }), line("b", 10000)], [bundle]);
  expect(shared).toMatchObject({
    itemsMinor: 15000,
    totalMinor: 12000,
    lines: [{ totalMinor: 4000 }, { totalMinor: 8000 }],
    adjustments: [{ amount: -3000 }],
  });
});

it("FIX1 недостижимый минимум не перебирает 21^5 распределений, достижимый минимум сохраняет допустимый вариант", () => {
  const lines = Array.from({ length: 5 }, (_, i) => line(String(i), (100 + i) * 100, 20, { productId: "a" }));
  const auto = offer("automatic", { discount: { type: "percent", value: 1000 } });
  const start = performance.now();
  const result = calc(lines, [auto], "RUB", 2000000);
  expect(result.totalMinor).toBe(812000);
  expect(2000000 - orderMinimumBase(result)).toBe(1188000);
  expect(performance.now() - start).toBeLessThan(500);
  expect(calc([line("a", 10000, 2)], [auto], "RUB", 19000).totalMinor).toBe(18000);
});
