import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { postAuth, sellerFixture } from "../../testing/auth";
import { snapshot as base } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { cashbackFixture, customer } from "../cashback/testing";
import { catalogSql, catalogStub } from "../catalog/testing";
import { buyer, confirm, get, post, sellerPath, shop, terms } from "./testing";

beforeAll(setupPlatform);
afterEach(() => vi.useRealTimers());

it("ЛТ-04/05: settlement order, minor units, refunds, reversal, original day and accepted choice", async () => {
  vi.useFakeTimers({ now: new Date("2026-12-03T04:59:00Z"), toFake: ["Date"] });
  const a = await buyer(912345);
  const owner = await sellerFixture(shop);
  const settings = { ...terms, threshold: { amountMinor: 50000, windowDays: 2 } };
  await runInDurableObject(catalogStub(), (_instance, { storage }) =>
    storage.transactionSync(() => {
      storage.sql.exec(
        "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',5000)",
        customer,
      );
      const snapshot = cashbackFixture(storage, 1, 50000, 5000);
      const withDelivery = {
        ...snapshot,
        receiving: { mode: "delivery", address: "12 Test Street" },
        fulfillment: { mode: "delivery", available: true, tariff: "fixed", feeMinor: 10000, payee: "shop" },
        deliveryMinor: 10000,
        totalMinor: 55000,
      };
      const paidEarlier = {
        ...base,
        currency: "RUB",
        itemsMinor: 5000,
        totalMinor: 5000,
        lines: [{ ...base.lines[0], totalMinor: 5000 }],
        telegramLinked: true,
      };
      const cutoff = {
        ...paidEarlier,
        itemsMinor: 99000,
        totalMinor: 99000,
        lines: [{ ...base.lines[0], totalMinor: 99000 }],
      };
      storage.sql.exec("UPDATE orders SET status='handed',snapshot=? WHERE number=1", JSON.stringify(withDelivery));
      storage.sql.exec(
        "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(2,?,?,'ready','confirmed',?)",
        customer,
        Date.now(),
        JSON.stringify(paidEarlier),
      );
      storage.sql.exec(
        "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(3,?,?,'ready','confirmed',?)",
        customer,
        Date.now(),
        JSON.stringify(cutoff),
      );
    }),
  );
  const transition = (number: number, input: object, key = crypto.randomUUID()) =>
    postAuth(`/api/seller/orders/${number}/transition?store=lavka`, input, {
      ...owner.headers,
      "Idempotency-Key": key,
    });
  expect(
    (await postAuth(sellerPath, { action: "publish", expectedRevision: 0, terms: settings }, owner.headers)).status,
  ).toBe(200);
  const progress = async () => (await get("", a)).json();
  expect(await progress()).toMatchObject({
    participation: { amountMinor: 50000, countedMinor: 0, missingMinor: 50000 },
  });
  vi.setSystemTime(new Date("2026-12-01T05:00:00Z"));
  expect((await transition(3, { action: "markPickedUp", expectedRevision: 0 })).status).toBe(200);
  vi.setSystemTime(new Date("2026-12-02T05:00:00Z"));
  expect((await transition(1, { action: "complete", expectedRevision: 0, payment: { method: "debt" } })).status).toBe(
    200,
  );
  expect(await catalogSql("SELECT number FROM favorite_product_purchases WHERE number=1")).toEqual([]);
  expect(
    (await transition(1, { action: "recordPayment", expectedRevision: 1, amountMinor: 55000, method: "cash" })).status,
  ).toBe(200);
  vi.setSystemTime(new Date("2026-12-03T04:59:00Z"));
  expect(await progress()).toMatchObject({ participation: { countedMinor: 45000, missingMinor: 5000 } });
  expect(await (await post("", await confirm("sku-01", a), a)).json()).toMatchObject({
    error: { code: "FAVORITE_PURCHASES_REQUIRED" },
  });
  expect((await transition(2, { action: "markPickedUp", expectedRevision: 0 })).status).toBe(200);
  expect(await progress()).toMatchObject({ participation: { countedMinor: 50000, missingMinor: 0 } });
  expect((await post("", await confirm("sku-01", a), a)).status).toBe(200);
  expect(
    (
      await transition(1, {
        action: "openRefund",
        expectedRevision: 2,
        amountMinor: 10000,
        allocations: [{ kind: "variant", variantId: "sku", amountMinor: 10000 }],
      })
    ).status,
  ).toBe(200);
  expect(await progress()).toMatchObject({ participation: { countedMinor: 50000 } });
  const key = crypto.randomUUID();
  const refund = { action: "markRefundReturned", expectedRevision: 3 };
  const returned = await transition(1, refund, key);
  expect(returned.status).toBe(200);
  expect(await (await transition(1, refund, key)).json()).toEqual(await returned.json());
  expect(await progress()).toMatchObject({
    activeProductId: "product-01",
    participation: { countedMinor: 40000, missingMinor: 10000 },
  });
  expect((await transition(1, { action: "rollback", expectedRevision: 4, reason: "Проверка оплаты" })).status).toBe(
    200,
  );
  expect(await progress()).toMatchObject({ participation: { countedMinor: 5000 } });
  expect((await transition(1, { action: "complete", expectedRevision: 5 })).status).toBe(200);
  expect(await progress()).toMatchObject({ participation: { countedMinor: 40000 } });
  vi.setSystemTime(new Date("2026-12-04T05:00:00Z"));
  expect(await progress()).toMatchObject({ activeProductId: "product-01", participation: { countedMinor: 5000 } });
  expect(
    await catalogSql("SELECT number,qualified_at,amount_minor FROM favorite_product_purchases WHERE number=1"),
  ).toEqual([{ number: 1, qualified_at: Date.parse("2026-12-02T05:00:00Z"), amount_minor: 35000 }]);
});

it("counts proven legacy purchases in fully containing windows and reports ambiguous boundary separately", async () => {
  vi.useFakeTimers({ now: new Date("2026-12-03T04:59:00Z"), toFake: ["Date"] });
  const a = await buyer(73295);
  const owner = await sellerFixture(shop);
  const old = Date.parse("2026-12-02T04:59:00Z");
  await catalogSql(
    "INSERT INTO favorite_product_purchases(number,customer,qualified_at,amount_minor,qualified_from,qualified_through) VALUES(99,'telegram:73295',NULL,50000,?,?)",
    old,
    Date.now(),
  );
  const publish = (expectedRevision: number, windowDays: number) =>
    postAuth(
      sellerPath,
      { action: "publish", expectedRevision, terms: { ...terms, threshold: { amountMinor: 50000, windowDays } } },
      owner.headers,
    );
  const current = await catalogSql(
    "SELECT json_extract(value,'$.revision') AS revision FROM settings WHERE key='favorite_product_program'",
  );
  const revision = Number(current[0]?.revision ?? 0);
  expect((await publish(revision, 2)).status).toBe(200);
  expect(await (await get("", a)).json()).toMatchObject({
    participation: { countedMinor: 50000, uncertainMinor: 0, missingMinor: 0 },
    canChoose: true,
  });
  expect((await publish(revision + 1, 1)).status).toBe(200);
  expect(await (await get("", a)).json()).toMatchObject({
    participation: { countedMinor: 0, uncertainMinor: 50000, missingMinor: null },
    canChoose: false,
    reason: "purchases-uncertain",
  });
  expect(await (await post("", await confirm("sku-01", a), a)).json()).toMatchObject({
    error: { code: "FAVORITE_PURCHASES_UNCERTAIN" },
  });
  await catalogSql(
    "INSERT INTO favorite_product_purchases(number,customer,qualified_at,amount_minor) VALUES(100,'telegram:73295',?,50000)",
    Date.now(),
  );
  expect(await (await get("", a)).json()).toMatchObject({
    participation: { countedMinor: 50000, uncertainMinor: 50000, missingMinor: 0 },
    canChoose: true,
  });
});
