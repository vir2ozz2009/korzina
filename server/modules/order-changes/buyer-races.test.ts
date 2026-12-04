import { beforeAll, expect, it } from "vitest";
import { orderLineKey } from "../../../src/shared/contracts/order-changes";
import { postAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { buyerCompositionFixture, curd, milk } from "./buyer.testing";

beforeAll(setupPlatform);
it("ДО-14: исходный порог промокода остаётся после удаления всей скидочной строки", async () => {
  const order = await buyerCompositionFixture({
    minimumMinor: 100000,
    lines: [
      { ...milk, totalMinor: 39000, promoSavingsMinor: 1000 },
      { ...curd, quantity: 6, totalMinor: 180000 },
    ],
    adjustments: [
      {
        kind: "promotion",
        sourceId: "floor-code",
        label: "Код",
        code: "FLOOR",
        minimumMinor: 150000,
        amount: -1000,
        allocations: [{ variantId: milk.variantId, amount: 1000 }],
      },
    ],
  });
  const input = { expectedVersion: 0, edits: [{ kind: "quantity" as const, lineId: milk.variantId, quantity: 0 }] };
  const quote = await order.preview(input);
  expect((await order.save({ ...input, quote: quote.quote })).status).toBe(200);
  expect((await order.view()).adjustments).toEqual([]);
  expect(
    (await order.quote({ expectedVersion: 1, edits: [{ kind: "quantity", lineId: curd.variantId, quantity: 4 }] }))
      .status,
  ).toBe(409);
});

it("ДО-20: предел тела позволяет отправить предусмотренную контрактом сверку32КБ", async () => {
  const order = await buyerCompositionFixture();
  const result = await order.save({
    expectedVersion: 0,
    edits: [{ kind: "quantity", lineId: milk.variantId, quantity: 3 }],
    quote: "x".repeat(32000),
  });
  expect(result.status).toBe(409);
  expect(await result.json()).toMatchObject({ error: { code: "QUOTE_CHANGED" } });
});

it("Решение Андрея04.12: старый заказ без исходного минимума не имеет входа и отвергает прямые команды", async () => {
  const order = await buyerCompositionFixture({ minimumMinor: undefined });
  const current = await order.view();
  expect(current.compositionAccess).toMatchObject({ allowed: false, reason: "Изменение заказа недоступно" });
  const input = { expectedVersion: 0, edits: [{ kind: "quantity" as const, lineId: milk.variantId, quantity: 3 }] };
  expect((await order.quote(input)).status).toBe(409);
  expect((await order.save({ ...input, quote: "old" })).status).toBe(409);
  expect((await order.view()).version).toBe(0);
});

it("ДО-06/07: гонка за последнюю штуку имеет одного победителя, проигравший не меняет вторую строку", async () => {
  const a = await buyerCompositionFixture();
  const b = await buyerCompositionFixture();
  await catalogSql("UPDATE variants SET stock=1 WHERE id='sku-01'");
  const input = {
    expectedVersion: 0,
    edits: [
      { kind: "quantity" as const, lineId: milk.variantId, quantity: 3 },
      { kind: "quantity" as const, lineId: curd.variantId, quantity: 1 },
    ],
  };
  const [aq, bq] = await Promise.all([a.preview(input), b.preview(input)]);
  const results = await Promise.all([a.save({ ...input, quote: aq.quote }), b.save({ ...input, quote: bq.quote })]);
  expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
  expect(await catalogSql("SELECT stock FROM variants WHERE id='sku-01'")).toEqual([{ stock: 0 }]);
  expect(await catalogSql("SELECT stock FROM variants WHERE id='sku-02'")).toEqual([{ stock: 11 }]);
  expect([(await a.view()).version, (await b.view()).version].sort()).toEqual([0, 1]);
});

it("ДО-03/16: добавление исходного SKU после продавцовой замены не перезаписывает чужую строку с тем же ID", async () => {
  const order = await buyerCompositionFixture({
    lines: [
      { ...curd, lineId: milk.variantId },
      { ...milk, variantId: "sku-07" },
    ],
  });
  const input = { expectedVersion: 0, edits: [{ kind: "add" as const, variantId: milk.variantId, quantity: 1 }] };
  const quote = await order.preview(input);
  expect((await order.save({ ...input, quote: quote.quote })).status).toBe(200);
  const current = await order.view();
  expect(current.lines).toHaveLength(3);
  expect(new Set(current.lines.map(orderLineKey)).size).toBe(3);
  expect(current.lines.find((line) => line.variantId === curd.variantId)?.quantity).toBe(2);
});

it("ДО-16/18: повтор после переноса владения запрещён, отмена освобождает только актуальный резерв один раз", async () => {
  const order = await buyerCompositionFixture();
  const input = {
    expectedVersion: 0,
    edits: [
      { kind: "quantity" as const, lineId: milk.variantId, quantity: 3 },
      { kind: "quantity" as const, lineId: curd.variantId, quantity: 0 },
    ],
  };
  const quote = await order.preview(input);
  const key = crypto.randomUUID();
  expect((await order.save({ ...input, quote: quote.quote }, key)).status).toBe(200);
  const cancel = { expectedVersion: 1 };
  const headers = { ...order.headers, "Idempotency-Key": crypto.randomUUID() };
  expect((await postAuth(`${order.path}/cancel?shop=lavka`, cancel, headers)).status).toBe(200);
  expect((await postAuth(`${order.path}/cancel?shop=lavka`, cancel, headers)).status).toBe(200);
  expect(await catalogSql("SELECT id,stock FROM variants WHERE id IN ('sku-01','sku-02') ORDER BY id")).toEqual([
    { id: "sku-01", stock: 12 },
    { id: "sku-02", stock: 12 },
  ]);
  await catalogSql("UPDATE orders SET customer='telegram:merged-owner' WHERE number=?", order.number);
  expect((await order.save({ ...input, quote: quote.quote }, key)).status).toBe(404);
});

it("ДО-03/06/14: новый SKU по120, без акционных80; повтор/чужой ID/неполный состав не применяются", async () => {
  const order = await buyerCompositionFixture();
  await catalogSql("UPDATE variants SET price_minor=8000,old_price_minor=12000 WHERE id='sku-07'");
  const input = { expectedVersion: 0, edits: [{ kind: "add" as const, variantId: "sku-07", quantity: 1 }] };
  expect((await order.preview(input)).lines[0].after).toMatchObject({ priceMinor: 12000, totalMinor: 12000 });
  expect((await order.quote({ ...input, edits: [...input.edits, ...input.edits] })).status).toBe(400);
  expect(
    (await order.quote({ expectedVersion: 0, edits: [{ kind: "quantity", lineId: "other-order-line", quantity: 0 }] }))
      .status,
  ).toBe(400);
  expect((await order.view()).version).toBe(0);
});
