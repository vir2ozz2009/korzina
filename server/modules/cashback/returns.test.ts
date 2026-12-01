import { runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { catalogRequest, catalogStub } from "../catalog/testing";
import type { OrderRow } from "../checkout/buyer-orders";
import { openSellerRefund, returnSellerRefund } from "../seller-orders/refunds";
import { readCashbackAccount } from "./ledger";
import { syncCashbackOrder } from "./lifecycle";
import {
  cashbackDecrease,
  cashbackReturnUnits,
  previewCashbackMoneyRefund,
  recordCashbackMoneyRefund,
  refreshCompositionCashback,
  removeCompositionCashback,
  returnCashbackOnly,
} from "./returns";
import { cashbackFixture, customer, paidFinance } from "./testing";

async function fixture(check: (storage: DurableObjectStorage) => void) {
  const shop = `cashback-returns-${crypto.randomUUID()}`;
  await (await catalogRequest("live?ids=sku-01", shop)).arrayBuffer();
  await runInDurableObject(catalogStub(shop), (_instance, ctx) =>
    ctx.storage.transactionSync(() => check(ctx.storage)),
  );
}
const row: OrderRow = {
  number: 1,
  customer,
  status: "completed",
  version: 0,
  created_at: 0,
  payment_status: "confirmed",
  proof_media_id: null,
  snapshot: "{}",
  fulfillment_state: "{}",
};
it("КБ-10: открытие480/120 не проводит бонус; выплата восстанавливает ровно120 из исходных долей", async () => {
  await fixture((storage) => {
    storage.sql.exec(
      "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',20000)",
      customer,
    );
    const units = [
      {
        id: "first:0",
        variantId: "first",
        unitIndex: 0,
        goodsMinor: 60000,
        spendMinor: 12000,
        moneyMinor: 48000,
        eligible: true,
      },
      {
        id: "second:0",
        variantId: "second",
        unitIndex: 0,
        goodsMinor: 40000,
        spendMinor: 8000,
        moneyMinor: 32000,
        eligible: true,
      },
    ];
    const order = cashbackFixture(storage, 1, 100000, 20000, "sku", "RUB", units);
    const finance = paidFinance(80000);
    syncCashbackOrder(storage, row, order, finance, "completed");
    const opened = openSellerRefund(row, order, finance, 48000, [
      { kind: "variant", variantId: "first", amountMinor: 48000 },
    ]);
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(0);
    const returned = returnSellerRefund(row, order, opened, { action: "markRefundReturned", expectedRevision: 0 });
    expect(previewCashbackMoneyRefund(storage, 1, order, opened, returned.finance)).toBe(12000);
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(0);
    recordCashbackMoneyRefund(storage, 1, order, opened, returned.finance);
    syncCashbackOrder(storage, row, order, returned.finance, "completed");
    syncCashbackOrder(storage, row, order, returned.finance, "completed");
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(12000);
    expect(order.cashback).toMatchObject({ restoredMinor: 12000, spentMinor: 8000, creditedMinor: 0 });
  });
});
it("КБ-11: денежные20+20 восстанавливают5+5, полный C восстанавливает20 без влияния доставки", async () => {
  await fixture((storage) => {
    storage.sql.exec("INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',2000)", customer);
    const order = cashbackFixture(storage, 1, 10000, 2000);
    let finance = paidFinance(8000);
    syncCashbackOrder(storage, row, order, finance, "completed");
    for (const amountMinor of [2000, 2000, 4000]) {
      const opened = openSellerRefund(row, order, finance, amountMinor, [
        { kind: "variant", variantId: "sku", amountMinor },
      ]);
      const returned = returnSellerRefund(row, order, opened, { action: "markRefundReturned", expectedRevision: 0 });
      recordCashbackMoneyRefund(storage, 1, order, finance, returned.finance);
      finance = returned.finance;
      syncCashbackOrder(storage, row, order, finance, "completed");
      expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(finance.returnedMinor / 4);
    }
    expect(order.cashback?.restoredMinor).toBe(2000);
  });
});
it("КБ-11: полностью бонусный возврат только исходной C=0 единицы, без денег и повторного расхода", async () => {
  await fixture((storage) => {
    storage.sql.exec(
      "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',10000)",
      customer,
    );
    const order = cashbackFixture(storage, 1, 10000, 10000);
    syncCashbackOrder(storage, row, order, paidFinance(0), "completed");
    expect(cashbackReturnUnits(storage, 1)).toHaveLength(1);
    const input = {
      action: "returnCashback" as const,
      expectedRevision: 0,
      unitIds: ["sku:0"],
      comment: "Возврат исходной единицы",
    };
    returnCashbackOnly(storage, 1, "completed", input);
    syncCashbackOrder(storage, row, order, paidFinance(0), "completed");
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(10000);
    expect(cashbackReturnUnits(storage, 1)).toHaveLength(0);
    expect(() => returnCashbackOnly(storage, 1, "completed", input)).toThrow();
    expect(storage.sql.exec("SELECT id FROM seller_money_operations WHERE number=1").toArray()).toHaveLength(0);
  });
});
it("КБ-17: удаление исходной единицы освобождает её долю, последующая автоматическая выплата не повторяет её", async () => {
  await fixture((storage) => {
    storage.sql.exec("INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',2000)", customer);
    const order = cashbackFixture(storage, 1, 10000, 2000);
    syncCashbackOrder(storage, row, order, paidFinance(8000), "completed");
    removeCompositionCashback(storage, 1, [
      { id: "sku", kind: "remove", status: "applied", before: order.lines[0], after: null, deltaMinor: -8000 },
    ]);
    order.lines = [];
    order.itemsMinor = 0;
    order.totalMinor = 0;
    syncCashbackOrder(storage, row, order, paidFinance(8000), "completed");
    const returned = returnSellerRefund(row, order, paidFinance(8000), {
      action: "markRefundReturned",
      expectedRevision: 0,
    });
    recordCashbackMoneyRefund(storage, 1, order, paidFinance(8000), returned.finance);
    syncCashbackOrder(storage, row, order, returned.finance, "completed");
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(2000);
  });
});

it("КБ-11: preview каждого частичного платежа учитывает накопленное округление", async () => {
  await fixture((storage) => {
    storage.sql.exec("INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',2)", customer);
    const order = cashbackFixture(storage, 1, 5, 2);
    let finance = paidFinance(3);
    syncCashbackOrder(storage, row, order, finance, "completed");
    for (const expected of [0, 1, 1]) {
      const opened = openSellerRefund(row, order, finance, 1, [{ kind: "items", amountMinor: 1 }]);
      const returned = returnSellerRefund(row, order, opened, { action: "markRefundReturned", expectedRevision: 0 });
      expect(previewCashbackMoneyRefund(storage, 1, order, opened, returned.finance)).toBe(expected);
      recordCashbackMoneyRefund(storage, 1, order, opened, returned.finance);
      finance = returned.finance;
      syncCashbackOrder(storage, row, order, finance, "completed");
    }
    expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(2);
  });
});

it("КБ-17: снижение количества сохраняет исходную денежную цену оставшихся единиц и текущую скидку", async () => {
  await fixture((storage) => {
    storage.sql.exec(
      "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',20000)",
      customer,
    );
    const units = [0, 1].map((unitIndex) => ({
      id: `sku:${unitIndex}`,
      variantId: "sku",
      unitIndex,
      goodsMinor: 50000,
      spendMinor: 10000,
      moneyMinor: 40000,
      eligible: true,
    }));
    const order = cashbackFixture(storage, 1, 100000, 20000, "sku", "RUB", units);
    order.lines = [{ ...order.lines[0], quantity: 2, totalMinor: 80000 }];
    order.adjustments = [{ kind: "cashback", sourceId: "cashback", label: "Кэшбэк", amount: -20000 }];
    const kept = cashbackDecrease(storage, 1, order.lines[0], 1);
    expect(kept).toBe(40000);
    const before = order.lines[0];
    const after = { ...before, quantity: 1, totalMinor: kept ?? 0 };
    removeCompositionCashback(storage, 1, [
      { id: "sku", kind: "decrease", status: "applied", before, after, deltaMinor: -40000 },
    ]);
    order.lines = [after];
    order.itemsMinor = 40000;
    order.totalMinor = 40000;
    refreshCompositionCashback(storage, 1, order);
    syncCashbackOrder(storage, row, order, paidFinance(0), "accepted");
    expect(order.itemsBeforeDiscountMinor).toBe(50000);
    expect(order.adjustments?.[0].amount).toBe(-10000);
    expect(readCashbackAccount(storage, customer, "RUB")).toMatchObject({
      availableMinor: 10000,
      reservedMinor: 10000,
    });
  });
});
