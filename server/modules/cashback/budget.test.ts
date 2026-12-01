import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import type { OrderResult } from "../../../src/shared/contracts/checkout";
import { customerCookie } from "../../auth/cookies";
import { assertSqlBudget, type SqlMetrics } from "../../metrics";
import { setupPlatform } from "../../testing/platform";
import { prepareCustomer } from "../auth/service";
import { catalogSql, catalogStub } from "../catalog/testing";
import { buy, getQuote, setupCheckout } from "../checkout/testing";

beforeAll(setupPlatform);
async function fixture(large = false) {
  await setupCheckout();
  await catalogSql("UPDATE catalog_state SET currency='RUB'");
  await catalogSql("UPDATE variants SET price_minor=10000,old_price_minor=NULL,stock=NULL WHERE id='sku-01'");
  const prepared = await prepareCustomer(`telegram:${large ? 771322 : 771321}`, "telegram");
  const subject = prepared.session.subject;
  await catalogSql(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,'telegram',?)",
    prepared.tokenHash,
    subject,
    prepared.session.expiresAt,
  );
  await catalogSql(
    "INSERT OR REPLACE INTO settings(key,value) VALUES('cashback_program',?)",
    JSON.stringify({ revision: 1, status: "active", published: { rateBps: 500, limitBps: 2000 }, draft: null }),
  );
  await catalogSql(
    "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',100000000)",
    subject,
  );
  const lines = Array.from({ length: large ? 50 : 1 }, (_, i) => ({
    variantId: `boundary-${i}`,
    quantity: large ? 999 : 1,
  }));
  await runInDurableObject(catalogStub(), (_instance, ctx) => {
    for (const line of lines)
      ctx.storage.sql.exec(
        "INSERT OR IGNORE INTO variants(id,product_id,name,price_minor,stock,visible) SELECT ?,product_id,?,10000,NULL,1 FROM variants WHERE id='sku-01'",
        line.variantId,
        line.variantId,
      );
  });
  const cookie = `${customerCookie("korzina-demo-lavka")}=${prepared.token}`;
  expect((await buy("cart", { addItems: lines, expectedRevision: 0 }, cookie)).status).toBe(200);
  expect(
    (await buy("receiving", { receiving: { mode: "pickup" }, expectedRevision: 1, complete: true }, cookie)).status,
  ).toBe(200);
  const selected = await buy(
    "cart",
    { cashback: { mode: "spend", amountMinor: null, withoutDiscounts: false }, expectedRevision: 2 },
    cookie,
  );
  expect(selected.status).toBe(200);
  const cart = await selected.json<Cart>();
  const quote = await getQuote(cookie);
  const key = crypto.randomUUID();
  const input = { quoteRevision: quote.quoteRevision, payment: "cash" };
  const place = () =>
    catalogStub().fetch(
      new Request("https://internal/api/checkout", {
        method: "POST",
        headers: {
          Cookie: cookie,
          "Content-Type": "application/json",
          "Idempotency-Key": key,
          "x-korzina-shop": encodeURIComponent(
            JSON.stringify({
              id: "korzina-demo-lavka",
              slug: "lavka",
              name: "Test",
              status: "active",
              plan: "base",
              createdAt: 0,
              features: { cashback: true, promotions: true, maps: true },
            }),
          ),
        },
        body: JSON.stringify(input),
      }),
    );
  return { subject, cart, place };
}
it("бонусный checkout: один расчёт, одна транзакция и ограниченные запросы сверх базового пути", async () => {
  const { place } = await fixture();
  const response = await place();
  expect(response.status).toBe(201);
  const metrics = JSON.parse(response.headers.get("x-korzina-sql") ?? "null") as SqlMetrics;
  console.log("cashback checkout budget", metrics);
  expect(metrics.transactions).toBe(1);
  assertSqlBudget(metrics, { sql: 18, rowsRead: 42, rowsWritten: 30 });
});
it("50×999: quote/order/reserve/replay сохраняются под SQLite limit без потери исходных долей", async () => {
  const { subject, cart, place } = await fixture(true);
  expect(cart.cashback?.units).toHaveLength(49950);
  const response = await place();
  expect(response.status).toBe(201);
  const order = await response.json<OrderResult>();
  expect(order.cashback?.units).toHaveLength(49950);
  const replay = await (await place()).json<OrderResult>();
  expect(replay).toEqual(order);
  const sizes = await catalogSql(
    "SELECT (SELECT length(snapshot) FROM orders WHERE customer=?) AS order_bytes,(SELECT length(state) FROM cashback_orders WHERE customer=?) AS state_bytes,(SELECT MAX(length(snapshot)) FROM checkout_quotes WHERE customer=?) AS quote_bytes,(SELECT length(response) FROM idempotency WHERE scope=?) AS replay_bytes",
    subject,
    subject,
    subject,
    `checkout:${subject}`,
  );
  for (const length of Object.values(sizes[0])) expect(Number(length)).toBeLessThan(100000);
}, 30000);
