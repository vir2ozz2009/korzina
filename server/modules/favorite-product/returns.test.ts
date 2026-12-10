import { beforeAll, expect, it } from "vitest";
import type { OrderResult } from "../../../src/shared/contracts/checkout";
import type { CompositionEdits, CompositionQuote } from "../../../src/shared/contracts/order-changes";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { buy, getQuote, setupCheckout } from "../checkout/testing";
import { favoritePricingFixture } from "./pricing-fixture";
import { buyer, confirm, post, sellerPath, shop, terms } from "./testing";

beforeAll(setupPlatform);
it("ЛТ-14 оплаченные 290 ₽ → возвращаем исходные 80 ₽, остаток 210 ₽ и доставка 30 ₽ после публикации 10%", async () => {
  await setupCheckout();
  await catalogSql("UPDATE catalog_state SET currency='RUB'");
  const [{ id }] = await catalogSql(
    "SELECT id FROM variants WHERE product_id!='product-01' AND product_available AND visible AND NOT product_paused AND sale_pause IS NULL LIMIT 1",
  );
  const other = String(id);
  await catalogSql(
    "UPDATE variants SET old_price_minor=NULL,price_minor=10000,stock=NULL WHERE id IN ('sku-01',?)",
    other,
  );
  await catalogSql(
    "UPDATE settings SET value=json_set(value,'$.delivery.mode','text','$.delivery.tariff',json('{\"kind\":\"fixed\",\"feeMinor\":3000}')) WHERE key='fulfillment'",
  );
  const owner = await sellerFixture(shop),
    a = await buyer(220224);
  const publish = (rateBps: number, expectedRevision: number) =>
    postAuth(sellerPath, { action: "publish", terms: { ...terms, rateBps }, expectedRevision }, owner.headers);
  expect((await publish(2000, 0)).status).toBe(200);
  expect((await post("", await confirm("sku-01", a), a)).status).toBe(200);
  expect(
    (
      await buy(
        "cart",
        {
          addItems: [
            { variantId: "sku-01", quantity: 2 },
            { variantId: other, quantity: 1 },
          ],
          expectedRevision: 0,
        },
        a.Cookie,
      )
    ).status,
  ).toBe(200);
  const receiving = {
    mode: "delivery",
    point: { lat: 10.7769, lon: 106.7009 },
    address: "Учебный дом",
    apartment: "1",
  };
  expect((await buy("receiving", { receiving, expectedRevision: 1, complete: true }, a.Cookie)).status).toBe(200);
  expect(await (await getAuth("/api/cart?shop=lavka", a)).json()).toMatchObject({ delivery: { feeMinor: 3000 } });
  const quote = await getQuote(a.Cookie);
  expect(quote).toMatchObject({ itemsMinor: 26000, deliveryMinor: 3000, totalMinor: 29000 });
  const placed = await buy("checkout", { quoteRevision: quote.quoteRevision, payment: "cash" }, a.Cookie);
  expect(placed.status).toBe(201);
  const order = await placed.json<OrderResult>();
  await catalogSql("UPDATE orders SET status='accepted',payment_status='confirmed' WHERE number=?", order.number);
  expect((await publish(1000, 1)).status).toBe(200);
  const path = `/api/seller/orders/${order.number}/composition`;
  const input = { expectedVersion: 0, edits: [{ lineId: "sku-01", kind: "unavailable", quantity: 1 }] };
  const proposal = await postAuth(`${path}/quote?store=lavka`, input, owner.headers);
  expect(proposal.status).toBe(200);
  const preview = await proposal.json<CompositionQuote>();
  expect(preview.lines[0]).toMatchObject({ deltaMinor: -8000, after: { totalMinor: 8000 } });
  const h = { ...owner.headers, "Idempotency-Key": crypto.randomUUID() };
  const apply = () => postAuth(`${path}?store=lavka`, { ...input, quote: preview.quote }, h);
  const first = await apply();
  expect(first.status).toBe(200);
  expect(await (await apply()).json()).toEqual(await first.json());
  expect(await (await getAuth(`/api/checkout/orders/${order.number}?shop=lavka`, a)).json()).toMatchObject({
    totalMinor: 21000,
    deliveryMinor: 3000,
    adjustments: [{ rateBps: 2000, amount: -2000, allocations: [{ units: [{ quantity: 1, paidMinor: 8000 }] }] }],
  });
});

it("FIX1 согласованная новая строка того же SKU сохраняет 2×100 отдельно от исходных 2×80, возврат 100", async () => {
  await catalogSql("UPDATE products SET sale_pause=NULL WHERE id='product-01'");
  const { actor, owner } = await favoritePricingFixture();
  const quote = await getQuote(actor.Cookie);
  const placed = await buy("checkout", { quoteRevision: quote.quoteRevision, payment: "cash" }, actor.Cookie);
  const order = await placed.json<OrderResult>();
  expect(order.totalMinor).toBe(16000);
  await catalogSql("UPDATE orders SET status='accepted',payment_status='confirmed' WHERE number=?", order.number);
  const path = `/api/seller/orders/${order.number}/composition`;
  const propose = async (input: CompositionEdits) => {
    const preview = await (await postAuth(`${path}/quote?store=lavka`, input, owner.headers)).json<CompositionQuote>();
    const h = { ...owner.headers, "Idempotency-Key": crypto.randomUUID() };
    const apply = () => postAuth(`${path}?store=lavka`, { ...input, quote: preview.quote }, h);
    const saved = await (await apply()).json<{ composition: { id: string } }>();
    expect(await (await apply()).json()).toEqual(saved);
    return { preview, saved };
  };
  const added = await propose({ expectedVersion: 0, edits: [{ kind: "add", variantId: "sku-01", quantity: 2 }] });
  const result = await postAuth(
    `/api/orders/${order.number}/composition?shop=lavka`,
    { expectedVersion: 1, changeId: added.saved.composition.id, lineId: "add:sku-01", decision: "accept" },
    actor,
  );
  expect(result.status).toBe(200);
  const reduced = await propose({
    expectedVersion: 2,
    edits: [{ kind: "unavailable", lineId: "add:sku-01", quantity: 1 }],
  });
  expect(reduced.preview.lines[0]).toMatchObject({ deltaMinor: -10000, after: { totalMinor: 10000 } });
  const current = await (await getAuth(`/api/checkout/orders/${order.number}?shop=lavka`, actor)).json<OrderResult>();
  expect(current).toMatchObject({
    totalMinor: 26000,
    lines: [{ totalMinor: 16000 }, { totalMinor: 10000 }],
    adjustments: [{ amount: -4000, allocations: [{ units: [{ quantity: 2, paidMinor: 8000 }] }] }],
  });
});
