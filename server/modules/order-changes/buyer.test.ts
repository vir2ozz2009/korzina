import { beforeAll, expect, it } from "vitest";
import type { BuyerCompositionEdits, BuyerCompositionQuote } from "../../../src/shared/contracts/order-changes";
import { assertSqlBudget, type SqlMetrics } from "../../metrics";
import { getAuth, postAuth } from "../../testing/auth";
import { signIn } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { buyerCompositionFixture, curd, milk } from "./buyer.testing";

beforeAll(setupPlatform);
const input = (edits: BuyerCompositionEdits["edits"], expectedVersion = 0) => ({ edits, expectedVersion });

it("ДО-01/02/05/07/10/11/17/18: атомарная правка, одна строка, остатки, история/очередь и повтор", async () => {
  const order = await buyerCompositionFixture();
  const edits = input([
    { kind: "quantity", lineId: milk.variantId, quantity: 3 },
    { kind: "quantity", lineId: curd.variantId, quantity: 0 },
    { kind: "add", variantId: "sku-07", quantity: 2 },
  ]);
  const quote = await order.preview(edits);
  expect(quote.totals).toMatchObject({ currentMinor: 90_000, paidMinor: 100_000, refundMinor: 10_000 });
  expect(await catalogSql("SELECT stock FROM variants WHERE id='sku-01'")).toEqual([{ stock: 10 }]);
  const key = crypto.randomUUID();
  const first = await order.save({ ...edits, quote: quote.quote }, key);
  expect(first.status, await first.clone().text()).toBe(200);
  const result = await first.json();
  expect(await (await order.save({ ...edits, quote: quote.quote }, key)).json()).toEqual(result);
  expect(await order.view()).toMatchObject({
    number: order.number,
    version: 1,
    totalMinor: 90_000,
    composition: { by: "buyer", expiresAt: null },
  });
  expect((await order.sellerView()).packed).toEqual([]);
  expect((await order.view()).lines.map((line) => [line.variantId, line.quantity])).toEqual([
    ["sku-01", 3],
    ["sku-07", 2],
  ]);
  expect(
    await catalogSql("SELECT id,stock FROM variants WHERE id IN ('sku-01','sku-02','sku-07') ORDER BY id"),
  ).toEqual([
    { id: "sku-01", stock: 9 },
    { id: "sku-02", stock: 12 },
    { id: "sku-07", stock: 8 },
  ]);
  expect(
    await catalogSql("SELECT p.sale_pause FROM products p JOIN variants v ON v.product_id=p.id WHERE v.id='sku-02'"),
  ).toEqual([{ sale_pause: null }]);
  expect(await catalogSql("SELECT event FROM buyer_order_events WHERE order_number=?", order.number)).toEqual([
    { event: "composition.applied" },
  ]);
  expect(
    await catalogSql("SELECT kind FROM workday_notice WHERE order_number=? AND recipient IS NULL", order.number),
  ).toEqual([{ kind: "composition.applied" }]);
  expect((await order.save({ ...edits, quote: "other" }, key)).status).toBe(409);
  const second = input([{ kind: "quantity", lineId: "sku-01", quantity: 2 }], 1);
  const secondQuote = await order.preview(second);
  expect((await order.save({ ...second, quote: secondQuote.quote })).status).toBe(200);
  expect(await catalogSql("SELECT COUNT(*) AS n FROM buyer_order_events WHERE order_number=?", order.number)).toEqual([
    { n: 2 },
  ]);
});

it("ДО-03/06/11: 90 + сохранённые100 =190; отмена добавления и последующее уменьшение сохраняют исходные доли", async () => {
  const order = await buyerCompositionFixture({
    lines: [{ ...milk, quantity: 1, priceMinor: 10_000, totalMinor: 9_000, promoSavingsMinor: 1_000 }, curd],
    adjustments: [
      {
        kind: "promotion",
        sourceId: "old",
        label: "Скидка",
        amount: -1000,
        allocations: [{ variantId: milk.variantId, amount: 1000 }],
      },
    ],
  });
  await catalogSql("UPDATE variants SET price_minor=12000 WHERE id='sku-01'");
  const edits = input([{ kind: "quantity", lineId: milk.variantId, quantity: 2 }]);
  const quote = await order.preview(edits);
  expect(quote.lines[0].after).toMatchObject({
    quantity: 2,
    priceMinor: 10000,
    totalMinor: 19000,
    promoSavingsMinor: 1000,
  });
  await catalogSql("UPDATE variants SET price_minor=18000 WHERE id='sku-01'");
  expect((await order.save({ ...edits, quote: quote.quote })).status).toBe(200);
  const reduced = input([{ kind: "quantity", lineId: milk.variantId, quantity: 1 }], 1);
  const after = await order.preview(reduced);
  // O6 retains ordinary units first: the added unit remains, the discounted unit leaves.
  expect(after.lines[0].after).toMatchObject({ totalMinor: 10000, promoSavingsMinor: 0 });
});

it.each(["ready", "handed", "completed", "cancelled"])(
  "ДО-04: %s запрещён прямым запросом, без записи",
  async (stage) => {
    const order = await buyerCompositionFixture({}, stage);
    const edits = input([{ kind: "quantity", lineId: milk.variantId, quantity: 3 }]);
    expect((await order.quote(edits)).status).toBe(409);
    expect((await order.save({ ...edits, quote: "stale" })).status).toBe(409);
    expect((await order.view()).version).toBe(0);
  },
);

it("ДО-04/06/09/16: гонки цены, остатков, готовности/замены/версии и изоляция", async () => {
  const order = await buyerCompositionFixture();
  const edits = input([
    { kind: "add", variantId: "sku-07", quantity: 2 },
    { kind: "quantity", lineId: milk.variantId, quantity: 1 },
  ]);
  const quote = await order.preview(edits);
  await catalogSql("UPDATE variants SET price_minor=17000 WHERE id='sku-07'");
  expect(await (await order.save({ ...edits, quote: quote.quote })).json()).toMatchObject({
    error: { code: "QUOTE_CHANGED" },
  });
  await catalogSql("UPDATE variants SET price_minor=15000,stock=1 WHERE id='sku-07'");
  expect(await (await order.save({ ...edits, quote: quote.quote })).json()).toMatchObject({
    error: { code: "STOCK_CHANGED" },
  });
  expect((await order.view()).version).toBe(0);
  expect(await catalogSql("SELECT stock FROM variants WHERE id='sku-01'")).toEqual([{ stock: 10 }]);
  await catalogSql("UPDATE orders SET status='ready' WHERE number=?", order.number);
  expect(await (await order.save({ ...edits, quote: quote.quote })).json()).toMatchObject({
    error: { message: "Заказ уже собран, изменить его нельзя" },
  });
  const stranger = await signIn("+84902345678");
  expect((await postAuth(`${order.path}/edit/quote?shop=lavka`, edits, { Cookie: stranger.Cookie })).status).toBe(404);
  expect(
    (await postAuth(`${order.path}/edit?shop=test2`, { ...edits, quote: quote.quote }, order.headers)).status,
  ).not.toBe(200);
  expect((await postAuth(`${order.path}/edit?shop=lavka`, { ...edits, quote: quote.quote })).status).toBe(401);
});

it("ДО-09/10: пустой состав запрещён, можно атомарно сменить единственный товар, перенос времени сохраняется", async () => {
  const order = await buyerCompositionFixture({ lines: [milk] });
  const empty = input([{ kind: "quantity", lineId: milk.variantId, quantity: 0 }]);
  expect((await order.quote(empty)).status).toBe(400);
  const time = {
    id: crypto.randomUUID(),
    status: "pending",
    by: "seller",
    createdAt: Date.now(),
    expiresAt: Date.now() + 10000,
    before: null,
    proposed: { date: "2026-12-05" },
  };
  await catalogSql(
    "UPDATE orders SET fulfillment_state=json_set(fulfillment_state,'$.timeChange',json(?)) WHERE number=?",
    JSON.stringify(time),
    order.number,
  );
  const swap = input([...empty.edits, { kind: "add", variantId: "sku-07", quantity: 1 }]);
  const quote = await order.preview(swap);
  expect((await order.save({ ...swap, quote: quote.quote })).status).toBe(200);
  expect((await order.view()).timeChange).toEqual(time);
  expect((await order.view()).lines.map((line) => line.variantId)).toEqual(["sku-07"]);
  const pending = {
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    expiresAt: Date.now() + 10000,
    originalMinor: 1000,
    lines: [{ id: "pending", status: "pending" }],
  };
  await catalogSql(
    "UPDATE orders SET fulfillment_state=json_set(fulfillment_state,'$.composition',json(?)) WHERE number=?",
    JSON.stringify(pending),
    order.number,
  );
  expect(
    await (await order.quote(input([{ kind: "quantity", lineId: "sku-07", quantity: 2 }], 1))).json(),
  ).toMatchObject({ error: { message: "Сначала ответьте на замену" } });
});

it("ДО-12/13: фактический баланс, прежняя выплата и pending-чек не становятся поступлением", async () => {
  for (const [paidMinor, returnedMinor, expected] of [
    [100000, 20000, 50000],
    [40000, 0, 90000],
    [0, 0, 0],
  ]) {
    const order = await buyerCompositionFixture();
    await catalogSql(
      "UPDATE orders SET payment_status='pending_review',fulfillment_state=? WHERE number=?",
      JSON.stringify({ finance: { paidMinor, returnedMinor, waivedMinor: 0, debtOpened: paidMinor > 0 } }),
      order.number,
    );
    const edits = input([{ kind: "add", variantId: "sku-07", quantity: 2 }]);
    const quote = await order.preview(edits);
    expect(quote.totals.topUpMinor).toBe(expected);
    expect(quote.totals.refundMinor).toBe(0);
  }
});

it("ДО-14/20: сохранённый максимум порогов, точная граница и бюджеты сверки/применения", async () => {
  const order = await buyerCompositionFixture({
    minimumMinor: 100000,
    lines: [
      { ...milk, quantity: 4, totalMinor: 80000 },
      { ...curd, quantity: 3, totalMinor: 90000 },
    ],
    deliveryBenefit: {
      offerId: "free",
      name: "Доставка",
      revision: 1,
      baseMinor: 10000,
      quotedBaseMinor: 10000,
      amountMinor: 10000,
      state: "applied",
      terms: {
        name: "Доставка",
        kind: "automatic",
        delivery: true,
        minimumMinor: 150000,
        discount: { type: "fixed", value: 0 },
        scope: { type: "all" },
        confirmed: true,
      },
    },
  });
  const edits = input([{ kind: "quantity", lineId: milk.variantId, quantity: 3 }]);
  const response = await order.quote(edits);
  expect(response.status).toBe(200);
  assertSqlBudget(JSON.parse(response.headers.get("x-korzina-sql") ?? "{}") as SqlMetrics, { sql: 4 });
  const quote = await response.json<BuyerCompositionQuote>();
  expect(quote.floor).toEqual({ amountMinor: 150000, reason: "delivery" });
  expect((await order.quote(input([{ kind: "quantity", lineId: milk.variantId, quantity: 2 }]))).status).toBe(409);
  const applied = await order.save({ ...edits, quote: quote.quote });
  expect(applied.status).toBe(200);
  assertSqlBudget(JSON.parse(applied.headers.get("x-korzina-sql") ?? "{}") as SqlMetrics, { sql: 16 });
  const card = await getAuth(`${order.path}?shop=lavka`, order.headers);
  assertSqlBudget(JSON.parse(card.headers.get("x-korzina-sql") ?? "{}") as SqlMetrics, { sql: 3 });
});
