import { beforeAll, beforeEach, expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { OrderResult } from "../../../src/shared/contracts/checkout";
import { customerCookie } from "../../auth/cookies";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { prepareCustomer } from "../auth/service";
import { catalogSql } from "../catalog/testing";
import { buy, getQuote, setupCheckout } from "../checkout/testing";

beforeAll(setupPlatform);
beforeEach(async () => {
  await setupCheckout();
  await catalogSql("UPDATE catalog_state SET currency='RUB'");
  await catalogSql("UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=100 WHERE id='sku-01'");
  await catalogSql(
    "INSERT OR REPLACE INTO settings(key,value) VALUES('cashback_program',?)",
    JSON.stringify({
      revision: 1,
      publishedRevision: 1,
      status: "active",
      draft: null,
      published: { rateBps: 500, limitBps: 2000 },
    }),
  );
});
async function buyer(balance = 20000) {
  const prepared = await prepareCustomer(`telegram:${Math.floor(Math.random() * 1e10)}`, "telegram");
  const subject = prepared.session.subject;
  await catalogSql(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,'telegram',?)",
    prepared.tokenHash,
    subject,
    prepared.session.expiresAt,
  );
  await catalogSql(
    "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',?)",
    subject,
    balance,
  );
  const cookie = `${customerCookie("korzina-demo-lavka")}=${prepared.token}`;
  expect((await buy("cart", { variantId: "sku-01", quantity: 1, expectedRevision: 0 }, cookie)).status).toBe(200);
  expect(
    (await buy("receiving", { receiving: { mode: "pickup" }, expectedRevision: 1, complete: true }, cookie)).status,
  ).toBe(200);
  return { subject, cookie };
}
it("КБ-08: checkout атомарно резервирует, конкурент получает конфликт; повтор тот же заказ", async () => {
  const { subject, cookie } = await buyer();
  const spend = await buy(
    "cart",
    { cashback: { mode: "spend", amountMinor: 15000, withoutDiscounts: false }, expectedRevision: 2 },
    cookie,
  );
  expect(spend.status).toBe(200);
  const quote = await getQuote(cookie);
  expect(quote).toMatchObject({
    totalMinor: 85000,
    lines: [{ totalMinor: 85000 }],
    cashback: { spendMinor: 15000, earnMinor: 0 },
  });
  const body = { quoteRevision: quote.quoteRevision, payment: "cash" };
  const key = crypto.randomUUID();
  const responses = await Promise.all([buy("checkout", body, cookie, key), buy("checkout", body, cookie)]);
  expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
  expect(responses[0].status).toBe(201);
  const order = await responses[0].json<OrderResult>();
  expect(await (await buy("checkout", body, cookie, key)).json()).toEqual(order);
  expect(
    await catalogSql("SELECT available_minor,reserved_minor FROM cashback_accounts WHERE customer=?", subject),
  ).toEqual([{ available_minor: 5000, reserved_minor: 15000 }]);
  expect(await catalogSql("SELECT number FROM cashback_orders WHERE customer=?", subject)).toHaveLength(1);
  const fresh = await (await getAuth("/api/cart?shop=lavka", { Cookie: cookie })).json<Cart>();
  expect(fresh.cashback?.requestedMinor).toBeNull();
});
it("КБ-14: пауза после quote отклоняет checkout без частичного заказа/резерва; черновик не меняет снимок", async () => {
  const { subject, cookie } = await buyer();
  const quote = await getQuote(cookie);
  await catalogSql(
    "UPDATE settings SET value=json_set(value,'$.revision',2,'$.draft',json(?)) WHERE key='cashback_program'",
    JSON.stringify({ rateBps: 1000, limitBps: 3000 }),
  );
  const placed = await buy("checkout", { quoteRevision: quote.quoteRevision, payment: "cash" }, cookie);
  expect(placed.status).toBe(201);
  expect(await placed.json()).toMatchObject({ cashback: { rateBps: 500, programRevision: 1 } });
  expect((await buy("cart", { variantId: "sku-01", quantity: 1, expectedRevision: 3 }, cookie)).status).toBe(200);
  expect(
    (await buy("receiving", { receiving: { mode: "pickup" }, expectedRevision: 4, complete: true }, cookie)).status,
  ).toBe(200);
  const next = await getQuote(cookie);
  await catalogSql(
    "UPDATE settings SET value=json_set(value,'$.status','paused','$.publishedRevision',3,'$.revision',3) WHERE key='cashback_program'",
  );
  const paused = await buy("checkout", { quoteRevision: next.quoteRevision, payment: "cash" }, cookie);
  expect(paused.status).toBe(409);
  expect(await catalogSql("SELECT number FROM orders WHERE customer=?", subject)).toHaveLength(1);
  expect(await catalogSql("SELECT reserved_minor FROM cashback_accounts WHERE customer=?", subject)).toEqual([
    { reserved_minor: 0 },
  ]);
});

it("КБ-11: полностью бонусный checkout и возврат не создают фиктивную оплату или долг", async () => {
  await catalogSql(
    "UPDATE settings SET value=json_set(value,'$.published.limitBps',10000) WHERE key='cashback_program'",
  );
  await catalogSql(
    "UPDATE settings SET value=? WHERE key='purchase_payment'",
    JSON.stringify({ minimumMinor: 0, methods: [] }),
  );
  const { subject, cookie } = await buyer(100000);
  const changed = await buy(
    "cart",
    { cashback: { mode: "spend", amountMinor: null, withoutDiscounts: false }, expectedRevision: 2 },
    cookie,
  );
  expect(changed.status).toBe(200);
  const quote = await getQuote(cookie);
  expect(quote).toMatchObject({ totalMinor: 0, cashback: { spendMinor: 100000, earnMinor: 0 } });
  const placed = await buy("checkout", { quoteRevision: quote.quoteRevision, payment: "cash" }, cookie);
  expect(placed.status).toBe(201);
  const order = await placed.json<OrderResult>();
  const seller = await sellerFixture("korzina-demo-lavka");
  const command = async (input: object, revision: number) =>
    postAuth(
      `/api/seller/orders/${order.number}/transition?store=lavka`,
      { ...input, expectedRevision: revision },
      seller.headers,
    );
  expect((await command({ action: "accept" }, 0)).status).toBe(200);
  expect((await command({ action: "setAllPacked", packed: true }, 1)).status).toBe(200);
  expect((await command({ action: "markReady" }, 2)).status).toBe(200);
  const complete = await command({ action: "markPickedUp" }, 3);
  expect(complete.status).toBe(200);
  expect(await complete.json()).toMatchObject({
    stage: "completed",
    balance: { outstandingMinor: 0, debtMinor: 0 },
    cashback: { spentMinor: 100000 },
  });
  const returned = await command(
    { action: "returnCashback", unitIds: quote.cashback?.units.map((u) => u.id), comment: "Учебный бонусный возврат" },
    4,
  );
  expect(returned.status).toBe(200);
  expect(await returned.json()).toMatchObject({ stage: "completed", cashback: { restoredMinor: 100000 } });
  expect(
    await catalogSql("SELECT available_minor,reserved_minor FROM cashback_accounts WHERE customer=?", subject),
  ).toEqual([{ available_minor: 100000, reserved_minor: 0 }]);
  expect(await catalogSql("SELECT id FROM seller_money_operations WHERE number=?", order.number)).toEqual([]);
});

it("КБ-15: self API не раскрывает черновик и чужой баланс, гостю и чужому магазину отказ", async () => {
  const { cookie } = await buyer(35000);
  await catalogSql(
    "UPDATE settings SET value=json_set(value,'$.draft',json(?)) WHERE key='cashback_program'",
    JSON.stringify({ rateBps: 1200, limitBps: 5000 }),
  );
  const response = await getAuth("/api/cashback?shop=lavka", { Cookie: cookie });
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toMatchObject({
    account: { availableMinor: 35000 },
    program: { draft: null, published: { rateBps: 500 } },
  });
  expect((await getAuth("/api/cashback?shop=lavka")).status).toBe(401);
  expect((await getAuth("/api/cashback?shop=test2", { Cookie: cookie })).status).toBe(401);
});
