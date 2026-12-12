import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import type { BuyerOrder } from "../../../src/shared/contracts/buyer-order";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { BuyerCompositionEdits, BuyerCompositionQuote } from "../../../src/shared/contracts/order-changes";
import type { SellerOrder } from "../../../src/shared/contracts/seller-order";
import { customerCookie } from "../../auth/cookies";
import { getAuth, postAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { prepareCustomer } from "../auth/service";
import { calculateCashback } from "../cashback/calculate";
import { encodeCashbackJson } from "../cashback/encoding";
import { reserveCashback } from "../cashback/ledger";
import { catalogSql, catalogStub } from "../catalog/testing";
import { buyerCompositionFixture, curd, milk } from "./buyer.testing";

beforeAll(setupPlatform);
async function bonusOrder(spend = false) {
  const order = await buyerCompositionFixture();
  const prepared = await prepareCustomer(`telegram:${Math.floor(Math.random() * 1e10)}`, "telegram");
  const customer = prepared.session.subject;
  await catalogSql(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,'telegram',?)",
    prepared.tokenHash,
    customer,
    prepared.session.expiresAt,
  );
  await catalogSql("UPDATE orders SET customer=? WHERE number=?", customer, order.number);
  const headers = { Cookie: `${customerCookie("korzina-demo-lavka")}=${prepared.token}` };
  await runInDurableObject(catalogStub(), (_instance, { storage }) => {
    const row = storage.sql
      .exec<{ snapshot: string }>("SELECT snapshot FROM orders WHERE number=?", order.number)
      .one();
    const snapshot = JSON.parse(row.snapshot);
    const lines = spend
      ? [
          { ...milk, quantity: 1, priceMinor: 50000, totalMinor: 50000 },
          { ...curd, quantity: 1, priceMinor: 50000, totalMinor: 50000 },
        ]
      : [milk, curd];
    const cart: Cart = {
      revision: 0,
      currency: "RUB",
      lines: lines.map((line) => ({
        ...line,
        stock: 10,
        available: true,
        oldPriceMinor: spend && line.variantId === curd.variantId ? 50000 : undefined,
      })),
      count: lines.reduce((n, l) => n + l.quantity, 0),
      totalMinor: 100000,
      itemsMinor: 100000,
      adjustments: [],
    };
    const calculated = calculateCashback(cart, { rateBps: 500, limitBps: 2000 }, 10000, {
      mode: spend ? "spend" : "earn",
      amountMinor: spend ? 10000 : null,
      withoutDiscounts: false,
    });
    // Historical snapshot: only milk was eligible before B1-CB-01. Keep its original
    // G/S/C shares so edits and refunds prove history is never repriced by today's calculator.
    if (spend)
      calculated.units = calculated.units.map((unit) => ({
        ...unit,
        eligible: unit.variantId === milk.variantId,
        spendMinor: unit.variantId === milk.variantId ? 10000 : 0,
        moneyMinor: unit.variantId === milk.variantId ? 40000 : 50000,
      }));
    const cashback = { ...calculated, mode: spend ? ("spend" as const) : ("earn" as const) };
    if (spend) {
      lines[0].totalMinor = 40000;
      snapshot.adjustments = [
        {
          kind: "cashback",
          sourceId: "cashback",
          label: "Баллы",
          amount: -10000,
          allocations: [{ variantId: milk.variantId, amount: 10000 }],
        },
      ];
      storage.sql.exec(
        "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',10000)",
        customer,
      );
    }
    Object.assign(snapshot, {
      lines,
      cashback,
      telegramLinked: true,
      totalMinor: spend ? 90000 : 100000,
      itemsMinor: spend ? 90000 : 100000,
      itemsBeforeDiscountMinor: 100000,
    });
    reserveCashback(storage, customer, order.number, cashback, "RUB");
    storage.sql.exec("UPDATE orders SET snapshot=? WHERE number=?", encodeCashbackJson(snapshot), order.number);
  });
  const quote = async (input: BuyerCompositionEdits) =>
    (await postAuth(`${order.path}/edit/quote?shop=lavka`, input, headers)).json<BuyerCompositionQuote>();
  const apply = async (input: BuyerCompositionEdits) => {
    const q = await quote(input);
    const result = await postAuth(`${order.path}/edit?shop=lavka`, { ...input, quote: q.quote }, headers);
    expect(result.status, await result.clone().text()).toBe(200);
    return result.json();
  };
  return { ...order, customer, headers, quote, apply };
}

it("ДО-14/15: удаление G500/S100/C400 восстанавливает100 и возвращает400, выплата не восстанавливает повторно; первоначальное списание запрещает начисление", async () => {
  const order = await bonusOrder(true);
  const edits: BuyerCompositionEdits = {
    expectedVersion: 0,
    edits: [{ kind: "quantity", lineId: milk.variantId, quantity: 0 }],
  };
  const preview = await order.quote(edits);
  expect(preview).toMatchObject({ restoredPointsMinor: 10000, totals: { currentMinor: 50000, refundMinor: 40000 } });
  await order.apply(edits);
  expect(
    await catalogSql("SELECT available_minor,reserved_minor FROM cashback_accounts WHERE customer=?", order.customer),
  ).toEqual([{ available_minor: 10000, reserved_minor: 0 }]);
  const returned = await postAuth(
    `/api/seller/orders/${order.number}/transition?store=lavka`,
    { action: "markRefundReturned", expectedRevision: 1 },
    order.seller.headers,
  );
  expect(returned.status, await returned.clone().text()).toBe(200);
  expect(
    await catalogSql("SELECT available_minor,reserved_minor FROM cashback_accounts WHERE customer=?", order.customer),
  ).toEqual([{ available_minor: 10000, reserved_minor: 0 }]);
  await catalogSql("UPDATE orders SET status='completed' WHERE number=?", order.number);
  const payment = await postAuth(
    `/api/seller/orders/${order.number}/transition?store=lavka`,
    { action: "recordPayment", expectedRevision: 2, amountMinor: 1, method: "cash" },
    order.seller.headers,
  );
  expect(payment.status).toBe(200);
  expect(
    await catalogSql(
      "SELECT json_extract(state,'$.target') AS target FROM cashback_orders WHERE number=?",
      order.number,
    ),
  ).toEqual([{ target: 0 }]);
});

it("ДО-03/07/11/14: добавленные единицы без баллов, уменьшение оставляет обычные, затем освобождает только исходные доли", async () => {
  const order = await bonusOrder(true);
  await order.apply({ expectedVersion: 0, edits: [{ kind: "quantity", lineId: milk.variantId, quantity: 2 }] });
  const reduced = await order.quote({
    expectedVersion: 1,
    edits: [{ kind: "quantity", lineId: milk.variantId, quantity: 1 }],
  });
  expect(reduced).toMatchObject({ restoredPointsMinor: 10000, lines: [{ after: { totalMinor: 50000 } }] });
  await order.apply({ expectedVersion: 1, edits: [{ kind: "quantity", lineId: milk.variantId, quantity: 1 }] });
  const next = await order.quote({
    expectedVersion: 2,
    edits: [{ kind: "quantity", lineId: milk.variantId, quantity: 0 }],
  });
  expect(next).toMatchObject({ restoredPointsMinor: 0, lines: [{ deltaMinor: -50000 }] });
});

it("ДО-15: итог1000→1300, после completed без доплаты0, после полной оплаты65 по исходным5%", async () => {
  const order = await bonusOrder();
  const original = await (await getAuth(`${order.path}?shop=lavka`, order.headers)).json<BuyerOrder>();
  expect(original.cashback?.earnMinor).toBe(5000);
  const saved = await order.apply({ expectedVersion: 0, edits: [{ kind: "add", variantId: "sku-07", quantity: 2 }] });
  expect(saved).toMatchObject({ totalMinor: 130000, cashback: { earnMinor: 6500, creditedMinor: 0 } });
  const buyer = await (await getAuth(`${order.path}?shop=lavka`, order.headers)).json<BuyerOrder>();
  const seller = await order.sellerView();
  for (const view of [buyer, seller]) expect(view.cashback).toMatchObject({ earnMinor: 6500, creditedMinor: 0 });
  await catalogSql("UPDATE orders SET status='completed' WHERE number=?", order.number);
  expect(
    await catalogSql(
      "SELECT json_extract(state,'$.target') AS target FROM cashback_orders WHERE number=?",
      order.number,
    ),
  ).toEqual([{ target: 0 }]);
  const paid = await postAuth(
    `/api/seller/orders/${order.number}/transition?store=lavka`,
    { action: "recordPayment", expectedRevision: 1, amountMinor: 30000, method: "cash" },
    order.seller.headers,
  );
  expect(paid.status, await paid.clone().text()).toBe(200);
  expect(
    await catalogSql(
      "SELECT json_extract(state,'$.target') AS target FROM cashback_orders WHERE number=?",
      order.number,
    ),
  ).toEqual([{ target: 6500 }]);
  const view = await getAuth(`${order.path}?shop=lavka`, order.headers);
  expect(view.status).toBe(200);
});

it("D-15.3-01: сохранённый прогноз3395 пересчитывается в6295 VND при чтении обеих карточек без оплаты и перезаписи заказа", async () => {
  const order = await bonusOrder();
  await runInDurableObject(catalogStub(), (_instance, { storage }) => {
    const row = storage.sql
      .exec<{ snapshot: string }>("SELECT snapshot FROM orders WHERE number=?", order.number)
      .one();
    const snapshot = JSON.parse(row.snapshot);
    Object.assign(snapshot, {
      currency: "VND",
      itemsMinor: 125900,
      totalMinor: 125900,
      lines: [{ ...milk, quantity: 2, totalMinor: 125900 }],
      cashback: { ...snapshot.cashback, earnMinor: 3395 },
    });
    storage.sql.exec(
      "UPDATE orders SET snapshot=?,status='ready',payment_status='unpaid',fulfillment_state='{}' WHERE number=?",
      encodeCashbackJson(snapshot),
      order.number,
    );
  });
  const before = await catalogSql("SELECT snapshot,fulfillment_state,version FROM orders WHERE number=?", order.number);
  const buyer = await (await getAuth(`${order.path}?shop=lavka`, order.headers)).json<BuyerOrder>();
  const seller = await (
    await getAuth(`/api/seller/orders/${order.number}?store=lavka`, order.seller.headers)
  ).json<SellerOrder>();
  for (const view of [buyer, seller]) {
    expect(view).toMatchObject({
      totalMinor: 125900,
      stage: "ready",
      paymentStatus: "unpaid",
      cashback: { earnMinor: 6295, creditedMinor: 0 },
    });
  }
  expect(
    await catalogSql("SELECT snapshot,fulfillment_state,version FROM orders WHERE number=?", order.number),
  ).toEqual(before);
  expect(await catalogSql("SELECT available_minor FROM cashback_accounts WHERE customer=?", order.customer)).toEqual(
    [],
  );
});
