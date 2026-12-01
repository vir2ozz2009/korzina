import { runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { catalogRequest, catalogStub } from "../catalog/testing";
import { cashbackHistory, readCashbackAccount } from "./ledger";
import { syncCashbackOrder } from "./lifecycle";
import { cashbackFixture, customer, paidFinance } from "./testing";

async function fixture(check: (storage: DurableObjectStorage) => void) {
  const shop = `cashback-life-${crypto.randomUUID()}`;
  await (await catalogRequest("live?ids=sku-01", shop)).arrayBuffer();
  await runInDurableObject(catalogStub(shop), (_instance, ctx) =>
    ctx.storage.transactionSync(() => check(ctx.storage)),
  );
}
it("КБ-02/14: completed и фактическая полная оплата в любом порядке; исходная ставка и повторы", async () => {
  await fixture((storage) => {
    const order = cashbackFixture(storage, 1, 24020);
    order.deliveryMinor = 10000;
    order.totalMinor = 34020;
    order.fulfillment = {
      mode: "delivery",
      available: true,
      inZone: true,
      tariff: "fixed",
      feeMinor: 10000,
      payee: "shop",
    };
    const row = { number: 1, customer };
    syncCashbackOrder(storage, row, order, paidFinance(34020), "placed");
    syncCashbackOrder(storage, row, order, paidFinance(24020), "completed");
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(0);
    syncCashbackOrder(storage, row, order, { ...paidFinance(24020), waivedMinor: 10000 }, "completed");
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(0);
    syncCashbackOrder(storage, row, order, paidFinance(34020), "completed");
    syncCashbackOrder(storage, row, order, paidFinance(34020), "completed");
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(1300);
    expect(cashbackHistory(storage, customer).history).toHaveLength(1);
    storage.sql.exec("DELETE FROM idempotency");
    syncCashbackOrder(storage, row, order, paidFinance(34020), "completed");
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(1300);
  });
});
it("КБ-02: поздняя доставка магазину блокирует награду до назначения и доплаты", async () => {
  await fixture((storage) => {
    const order = cashbackFixture(storage, 1);
    order.fulfillment = {
      mode: "delivery",
      available: true,
      inZone: true,
      tariff: "after_order",
      feeMinor: null,
      payee: "shop",
    };
    syncCashbackOrder(storage, { number: 1, customer }, order, paidFinance(100000), "completed");
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(0);
    order.deliveryMinor = 10000;
    order.totalMinor = 110000;
    const finance = { ...paidFinance(100000), deliveryAssigned: true };
    syncCashbackOrder(storage, { number: 1, customer }, order, finance, "completed");
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(0);
    syncCashbackOrder(storage, { number: 1, customer }, order, { ...finance, paidMinor: 110000 }, "completed");
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(5000);
  });
});
it("КБ-09/03: расход, откат в резерв, повторное выполнение и отмена без нового начисления", async () => {
  await fixture((storage) => {
    storage.sql.exec(
      "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',20000)",
      customer,
    );
    const order = cashbackFixture(storage, 1, 100000, 20000);
    const row = { number: 1, customer };
    syncCashbackOrder(storage, row, order, paidFinance(80000), "completed");
    expect(order.cashback).toMatchObject({ spentMinor: 20000, reservedMinor: 0, creditedMinor: 0 });
    syncCashbackOrder(storage, row, order, paidFinance(80000), "accepted");
    expect(readCashbackAccount(storage, customer, "RUB")).toMatchObject({ availableMinor: 0, reservedMinor: 20000 });
    syncCashbackOrder(storage, row, order, paidFinance(80000), "completed");
    syncCashbackOrder(storage, row, order, paidFinance(80000), "cancelled");
    syncCashbackOrder(storage, row, order, paidFinance(80000), "cancelled");
    expect(readCashbackAccount(storage, customer, "RUB")).toMatchObject({ availableMinor: 20000, reservedMinor: 0 });
  });
});
it("КБ-12/13: 50 начислено, 45 потрачено, коррекция15; резерв и восстановление не погашают её", async () => {
  await fixture((storage) => {
    const first = cashbackFixture(storage, 1);
    syncCashbackOrder(storage, { number: 1, customer }, first, paidFinance(100000), "completed");
    const other = cashbackFixture(storage, 2, 45000, 4500);
    const reduced = {
      ...paidFinance(100000),
      returnedMinor: 40000,
      salesRefund: { itemsMinor: 0, deliveryMinor: 0, variants: { sku: 40000 } },
    };
    syncCashbackOrder(storage, { number: 1, customer }, first, reduced, "completed");
    expect(readCashbackAccount(storage, customer, "RUB")).toMatchObject({
      availableMinor: 0,
      reservedMinor: 4500,
      correctionMinor: 1500,
    });
    syncCashbackOrder(storage, { number: 2, customer }, other, paidFinance(0), "cancelled");
    expect(readCashbackAccount(storage, customer, "RUB")).toMatchObject({
      availableMinor: 4500,
      correctionMinor: 1500,
    });
    const future = cashbackFixture(storage, 3, 40000);
    syncCashbackOrder(storage, { number: 3, customer }, future, paidFinance(40000), "completed");
    expect(readCashbackAccount(storage, customer, "RUB")).toMatchObject({ availableMinor: 5000, correctionMinor: 0 });
    syncCashbackOrder(storage, { number: 1, customer }, first, paidFinance(100000), "completed");
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(7000);
    syncCashbackOrder(storage, { number: 1, customer }, first, paidFinance(100000), "completed");
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(7000);
  });
});
it("КБ-13: обратная коррекция отменяет непокрытое и возвращает лишь удержанное", async () => {
  await fixture((storage) => {
    const first = cashbackFixture(storage, 1);
    syncCashbackOrder(storage, { number: 1, customer }, first, paidFinance(100000), "completed");
    cashbackFixture(storage, 2, 45000, 4500);
    syncCashbackOrder(storage, { number: 1, customer }, first, paidFinance(0), "completed");
    expect(readCashbackAccount(storage, customer, "RUB")).toMatchObject({ availableMinor: 0, correctionMinor: 4500 });
    syncCashbackOrder(storage, { number: 1, customer }, first, paidFinance(100000), "completed");
    expect(readCashbackAccount(storage, customer, "RUB")).toMatchObject({
      availableMinor: 500,
      correctionMinor: 0,
      reservedMinor: 4500,
    });
  });
});
