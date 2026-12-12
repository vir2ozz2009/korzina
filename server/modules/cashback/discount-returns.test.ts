import { runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { cartTotals } from "../../../src/shared/cart-totals";
import { catalogRequest, catalogStub } from "../catalog/testing";
import type { OrderRow } from "../checkout/buyer-orders";
import { openSellerRefund, returnSellerRefund } from "../seller-orders/refunds";
import { calculateCashback } from "./calculate";
import { readCashbackAccount } from "./ledger";
import { syncCashbackOrder } from "./lifecycle";
import { recordCashbackMoneyRefund } from "./returns";
import { readCashbackOrder } from "./state";
import { cashbackFixture, customer, paidFinance } from "./testing";

it("B1-CB-01/КБ-21: G900/S180/C720 после скидки; частичные возвраты, отмена и повторы сохраняют снимок", async () => {
  const shop = `b1-cb-return-${crypto.randomUUID()}`;
  await (await catalogRequest("live?ids=sku-01", shop)).arrayBuffer();
  await runInDurableObject(catalogStub(shop), (_instance, { storage }) =>
    storage.transactionSync(() => {
      const cart = {
        revision: 0,
        currency: "RUB",
        ...cartTotals([
          {
            variantId: "sku",
            productId: "product",
            name: "Учебный товар",
            unit: "шт",
            image: null,
            available: true,
            quantity: 1,
            stock: null,
            priceMinor: 100000,
          },
        ]),
        adjustments: [
          {
            kind: "promotion" as const,
            sourceId: "code",
            label: "10%",
            amount: -10000,
            allocations: [{ variantId: "sku", amount: 10000 }],
          },
        ],
        totalMinor: 90000,
      };
      const quote = calculateCashback(cart, { rateBps: 500, limitBps: 2000 }, 18000, {
        mode: "spend",
        amountMinor: null,
        withoutDiscounts: false,
      });
      expect(quote.units).toMatchObject([{ goodsMinor: 90000, spendMinor: 18000, moneyMinor: 72000 }]);
      storage.sql.exec(
        "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',18000)",
        customer,
      );
      const snapshot = cashbackFixture(storage, 1, 90000, 18000, "sku", "RUB", quote.units);
      const original = readCashbackOrder(storage, 1)?.state.original;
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
      let finance = paidFinance(72000);
      syncCashbackOrder(storage, row, snapshot, finance, "completed");
      for (const amountMinor of [36000, 36000]) {
        const opened = openSellerRefund(row, snapshot, finance, amountMinor, [
          { kind: "variant", variantId: "sku", amountMinor },
        ]);
        const returned = returnSellerRefund(row, snapshot, opened, {
          action: "markRefundReturned",
          expectedRevision: 0,
        });
        recordCashbackMoneyRefund(storage, 1, snapshot, finance, returned.finance);
        recordCashbackMoneyRefund(storage, 1, snapshot, returned.finance, returned.finance);
        finance = returned.finance;
        syncCashbackOrder(storage, row, snapshot, finance, "completed");
        syncCashbackOrder(storage, row, snapshot, finance, "completed");
        expect(readCashbackAccount(storage, customer, "RUB").availableMinor).toBe(finance.returnedMinor / 4);
      }
      syncCashbackOrder(storage, row, snapshot, finance, "cancelled");
      syncCashbackOrder(storage, row, snapshot, finance, "cancelled");
      expect(readCashbackAccount(storage, customer, "RUB")).toMatchObject({ availableMinor: 18000, reservedMinor: 0 });
      expect(snapshot.cashback).toMatchObject({ earnMinor: 0, creditedMinor: 0, restoredMinor: 18000 });
      expect(readCashbackOrder(storage, 1)?.state.original).toEqual(original);
    }),
  );
});
