import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import previousMigration from "../../shop/migrations/0040_favorite_product.sql?raw";
import migration from "../../shop/migrations/0041_favorite_product_purchase_history.sql?raw";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";

beforeAll(setupPlatform);

it("ЛТ-04/18: migration reconstructs documented paid intervals; never dates unverifiable purchases at deployment", async () => {
  await runInDurableObject(catalogStub(), (_instance, { storage }) => {
    storage.transactionSync(() => {
      for (const number of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
        storage.sql.exec(
          "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,'telegram:100',1,'completed','confirmed',?)",
          number,
          JSON.stringify(snapshot),
        );
      }
      const event = (number: number, kind: string, at: number, details?: string) =>
        storage.sql
          .exec<{ id: number }>(
            "INSERT INTO buyer_order_events(order_number,actor,event,created_at,details) VALUES(?,'seller',?,?,?) RETURNING id",
            number,
            kind,
            at,
            details ?? null,
          )
          .one().id;
      const pay = (number: number, at: number, amount: number | null) =>
        storage.sql.exec(
          "INSERT INTO seller_money_operations(id,number,occurred_at,currency,kind,amount_minor,method) VALUES(?,?,?,'VND','received',?,'cash')",
          event(number, "order.recordPayment", at),
          number,
          at,
          amount,
        );
      const complete = '{ "to": "completed" }';
      event(1, "order.markPickedUp", 100, complete);
      event(1, "order.rollback", 110, '{ "from": "completed", "to": "ready" }');
      pay(1, 120, 24000);
      pay(1, 130, 25000);
      event(1, "order.markPickedUp", 140, complete);
      event(2, "order.markPickedUp", 100, complete);
      pay(2, 120, 49000);
      event(3, "order.markPickedUp", 100, complete);
      const correction = (number: number, at: number, previous: number, current: number) =>
        event(
          number,
          "order.correctPayment",
          at,
          JSON.stringify({
            previous: { amountMinor: previous },
            current: { amountMinor: current },
          }),
        );
      event(4, "order.markPickedUp", 100, complete);
      pay(4, 120, 50000); // Stored operation reflects the last correction.
      correction(4, 130, 49000, 50000);
      pay(5, 100, null); // Legacy money rows can have timestamps but not individual amounts.
      pay(5, 120, null);
      event(5, "order.markPickedUp", 140, complete);
      pay(6, 100, 49000);
      correction(6, 110, 49000, 29000);
      event(6, "order.markPickedUp", 120, complete);
      correction(6, 140, 29000, 49000);
      storage.sql.exec(
        "UPDATE orders SET snapshot=?,fulfillment_state=? WHERE number=7",
        JSON.stringify({
          ...snapshot,
          deliveryMinor: 10000,
          totalMinor: 59000,
          fulfillment: { mode: "delivery", tariff: "after_order", payee: "shop" },
        }),
        JSON.stringify({ finance: { paidMinor: 59000, deliveryAssigned: true } }),
      );
      event(7, "order.complete", 100, complete);
      pay(7, 120, 59000);
      event(7, "order.setDeliveryFee", 140);
      // A paid-out overpayment consumes real cash, even though it does not reduce the invoice.
      const setFinance = (number: number, paidMinor: number, returnedMinor = 0, salesRefund?: object) =>
        storage.sql.exec(
          "UPDATE orders SET fulfillment_state=? WHERE number=?",
          JSON.stringify({
            finance: { paidMinor, returnedMinor, salesRefund },
          }),
          number,
        );
      const returned = (number: number, at: number, amount: number, kind: "items" | "overpayment") =>
        storage.sql.exec(
          "INSERT INTO seller_money_operations(id,number,occurred_at,currency,kind,amount_minor) VALUES(?,?,?,'VND','returned',?)",
          event(
            number,
            "order.markRefundReturned",
            at,
            JSON.stringify({ amountMinor: amount, allocations: [{ kind, amountMinor: amount }] }),
          ),
          number,
          at,
          amount,
        );
      pay(8, 10, 49000);
      returned(8, 20, 10000, "overpayment");
      correction(8, 30, 59000, 49000);
      event(8, "order.markPickedUp", 40, complete);
      pay(8, 50, 10000);
      setFinance(8, 59000, 10000);

      pay(9, 10, null);
      event(9, "order.markPickedUp", 20, complete);
      event(9, "order.rollback", 30, '{ "from": "completed", "to": "ready" }');
      pay(9, 40, null);
      event(9, "order.markPickedUp", 50, complete);
      setFinance(9, 78400);

      pay(10, 10, 49000);
      event(10, "order.markPickedUp", 20, complete);
      returned(10, 30, 10000, "items");
      setFinance(10, 49000, 10000, { itemsMinor: 10000, deliveryMinor: 0 });
      pay(11, 10, 49000);
      event(11, "order.markPickedUp", 20, complete);
      event(11, "order.rollback", 30, '{ "from": "completed", "to": "ready" }');
      event(
        11,
        "composition.applied",
        40,
        JSON.stringify({
          lines: [{ status: "applied", deltaMinor: -10000, before: { totalMinor: 10000 }, after: null }],
        }),
      );
      event(11, "order.markPickedUp", 50, complete);
      setFinance(11, 49000);
      pay(12, 10, null);
      event(12, "order.markPickedUp", 20, complete);
      event(12, "order.rollback", 30, '{ "from": "completed", "to": "ready" }');
      event(
        12,
        "composition.applied",
        40,
        JSON.stringify({
          lines: [{ status: "applied", deltaMinor: -10000, before: { totalMinor: 10000 }, after: null }],
        }),
      );
      event(12, "order.markPickedUp", 50, complete);
      setFinance(12, 49000);
      // The constructor already migrated the database. Apply just the historical data step to the legacy fixture.
      for (const raw of [previousMigration, migration]) {
        const dataStep = raw.split("--> statement-breakpoint").at(-1);
        if (!dataStep) throw new Error("Missing migration data step");
        storage.sql.exec(dataStep);
      }
    });
    expect(
      storage.sql
        .exec("SELECT number,qualified_at,amount_minor FROM favorite_product_purchases ORDER BY number")
        .toArray(),
    ).toEqual([
      { number: 1, qualified_at: 140, amount_minor: 49000 },
      { number: 2, qualified_at: 120, amount_minor: 49000 },
      { number: 3, qualified_at: null, amount_minor: 49000 },
      { number: 4, qualified_at: 120, amount_minor: 49000 },
      { number: 5, qualified_at: 140, amount_minor: 49000 },
      { number: 6, qualified_at: 140, amount_minor: 49000 },
      { number: 7, qualified_at: 140, amount_minor: 49000 },
      { number: 8, qualified_at: 50, amount_minor: 49000 },
      { number: 9, qualified_at: null, amount_minor: 49000 },
      { number: 10, qualified_at: 20, amount_minor: 39000 },
      { number: 11, qualified_at: 50, amount_minor: 49000 },
      { number: 12, qualified_at: 50, amount_minor: 49000 },
    ]);
    expect(
      storage.sql.exec("SELECT qualified_from,qualified_through FROM favorite_product_purchases WHERE number=9").one(),
    ).toEqual({ qualified_from: 20, qualified_through: 50 });
    expect(
      storage.sql
        .exec<{ qualified_from: number; qualified_through: number }>(
          "SELECT qualified_from,qualified_through FROM favorite_product_purchases WHERE number=3",
        )
        .one(),
    ).toMatchObject({ qualified_from: 100, qualified_through: expect.any(Number) });
  });
});
