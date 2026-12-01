import { runInDurableObject } from "cloudflare:test";
import { drizzle } from "drizzle-orm/durable-sqlite";
import { expect, it } from "vitest";
import { customerCookie } from "../../auth/cookies";
import { logoutCustomer, prepareCustomer, writeCustomer } from "../auth/service";
import { catalogRequest, catalogStub } from "../catalog/testing";
import { cashbackHistory, readCashbackAccount } from "./ledger";
import { syncCashbackOrder } from "./lifecycle";
import { mergeCashback } from "./merge";
import { cashbackFixture, customer, paidFinance } from "./testing";

it("КБ-18: merge переносит один счёт и события без повторного финансового эффекта; история индексирована", async () => {
  const shop = `cashback-identity-${crypto.randomUUID()}`;
  await (await catalogRequest("live?ids=sku-01", shop)).arrayBuffer();
  await runInDurableObject(catalogStub(shop), (_instance, ctx) =>
    ctx.storage.transactionSync(() => {
      const { storage } = ctx;
      const order = cashbackFixture(storage, 1);
      syncCashbackOrder(storage, { number: 1, customer }, order, paidFinance(100000), "completed");
      mergeCashback(storage, customer, "telegram:2");
      mergeCashback(storage, customer, "telegram:2");
      expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(0);
      expect(readCashbackAccount(storage, "telegram:2", "RUB").availableMinor).toBe(5000);
      expect(cashbackHistory(storage, customer).history).toHaveLength(0);
      expect(cashbackHistory(storage, "telegram:2").history).toHaveLength(1);
      const plan = storage.sql
        .exec(
          "EXPLAIN QUERY PLAN SELECT id FROM cashback_events WHERE customer=? AND (created_at,id)<(?,?) ORDER BY created_at DESC,id DESC LIMIT 11",
          "telegram:2",
          Date.now(),
          99,
        )
        .toArray();
      expect(JSON.stringify(plan)).toContain("cashback_history");
      expect(() => readCashbackAccount(storage, "telegram:2", "VND")).toThrow();
    }),
  );
});
it("П-08: выход и повторный вход очищают durable выбор списания без очистки баланса", async () => {
  const shop = `cashback-logout-${crypto.randomUUID()}`;
  await (await catalogRequest("live?ids=sku-01", shop)).arrayBuffer();
  const prepared = await prepareCustomer(customer, "telegram");
  await runInDurableObject(catalogStub(shop), async (_instance, ctx) => {
    const { storage } = ctx;
    const db = drizzle(storage);
    writeCustomer(db, prepared);
    storage.sql.exec(
      "INSERT INTO carts(customer,cashback_selection) VALUES(?,?)",
      customer,
      JSON.stringify({ mode: "spend", amountMinor: 2000 }),
    );
    await logoutCustomer(
      db,
      new Request("https://test", { headers: { Cookie: `${customerCookie(shop)}=${prepared.token}` } }),
      shop,
      storage,
    );
    expect(
      storage.sql.exec("SELECT cashback_selection AS selection,revision FROM carts WHERE customer=?", customer).one(),
    ).toEqual({ selection: null, revision: 1 });
    storage.sql.exec("UPDATE carts SET cashback_selection='{}' WHERE customer=?", customer);
    writeCustomer(db, await prepareCustomer(customer, "telegram"));
    expect(
      storage.sql.exec("SELECT cashback_selection AS selection,revision FROM carts WHERE customer=?", customer).one(),
    ).toEqual({ selection: null, revision: 2 });
  });
});
