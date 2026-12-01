import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogRequest, catalogStub } from "../catalog/testing";
import { readCashbackAccount } from "./ledger";
import { syncCashbackOrder } from "./lifecycle";
import { cashbackFixture, customer, paidFinance } from "./testing";

beforeAll(setupPlatform);
it("КБ-10/11/15: preview без записи, права, open/returned и полностью бонусный возврат с повтором", async () => {
  await (await catalogRequest("live?ids=sku-01")).arrayBuffer();
  const seller = await sellerFixture("korzina-demo-lavka");
  const employee = await sellerFixture("korzina-demo-lavka", "employee");
  await runInDurableObject(catalogStub(), (_instance, ctx) =>
    ctx.storage.transactionSync(() => {
      const { storage } = ctx;
      storage.sql.exec(
        "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',30000)",
        customer,
      );
      for (const number of [1, 2]) {
        const snapshot = cashbackFixture(storage, number, number === 1 ? 100000 : 10000, number === 1 ? 20000 : 10000);
        const finance = paidFinance(number === 1 ? 80000 : 0);
        syncCashbackOrder(storage, { number, customer }, snapshot, finance, "completed");
        storage.sql.exec(
          "UPDATE orders SET status='completed',snapshot=?,fulfillment_state=? WHERE number=?",
          JSON.stringify(snapshot),
          JSON.stringify({ finance }),
          number,
        );
      }
    }),
  );
  const previewInput = {
    expectedRevision: 0,
    amountMinor: 40000,
    allocations: [{ kind: "variant", variantId: "sku", amountMinor: 40000 }],
  };
  const preview = "/api/seller/orders/1/refund-preview?store=lavka";
  expect((await postAuth(preview, previewInput, employee.headers)).status).toBe(403);
  const result = await postAuth(preview, previewInput, seller.headers);
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({ cashbackMinor: 10000, amountMinor: 40000, revision: 0 });
  const transition = (number: number, input: unknown, key = crypto.randomUUID()) =>
    postAuth(`/api/seller/orders/${number}/transition?store=lavka`, input, {
      ...seller.headers,
      "Idempotency-Key": key,
    });
  const opened = await transition(1, { action: "openRefund", ...previewInput });
  expect(await opened.json()).toMatchObject({
    cashback: { restoredMinor: 0 },
    refund: { amountMinor: 40000, cashbackMinor: 10000 },
  });
  const input = { action: "markRefundReturned", expectedRevision: 1 };
  const key = crypto.randomUUID();
  const returned = await transition(1, input, key);
  const body = await returned.json();
  expect(body).toMatchObject({
    stage: "completed",
    cashback: { spentMinor: 10000, restoredMinor: 10000 },
    returnedMinor: 40000,
  });
  expect(await (await transition(1, input, key)).json()).toEqual(body);
  const bonusInput = { action: "returnCashback", expectedRevision: 0, unitIds: ["sku:0"], comment: "Вернули товар" };
  const bonusKey = crypto.randomUUID();
  const bonus = await transition(2, bonusInput, bonusKey);
  const bonusBody = await bonus.json();
  expect(bonusBody).toMatchObject({ stage: "completed", cashback: { spentMinor: 0, restoredMinor: 10000 } });
  expect(await (await transition(2, bonusInput, bonusKey)).json()).toEqual(bonusBody);
  await runInDurableObject(catalogStub(), (_instance, ctx) => {
    expect(readCashbackAccount(ctx.storage, customer, "RUB")).toMatchObject({
      availableMinor: 20000,
      reservedMinor: 0,
    });
    expect(ctx.storage.sql.exec("SELECT amount_minor FROM seller_money_operations WHERE number=1").toArray()).toEqual([
      { amount_minor: 40000 },
    ]);
    expect(ctx.storage.sql.exec("SELECT id FROM seller_money_operations WHERE number=2").toArray()).toHaveLength(0);
  });
});
