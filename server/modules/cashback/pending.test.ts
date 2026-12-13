import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import { pendingCashback } from "./pending";
import { cashbackFixture, customer } from "./testing";

beforeAll(setupPlatform);
it("Р5-22: прогноз50→65 по исходным5%, без доставки/баланса, списание0, отмена/начисление убирают ожидание", async () => {
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const saved = cashbackFixture(storage, 998001);
    const order = { ...saved, deliveryMinor: 10000, totalMinor: 110000 };
    storage.sql.exec("UPDATE orders SET snapshot=? WHERE number=998001", JSON.stringify(order));
    expect(pendingCashback(storage, customer).items).toEqual([{ number: 998001, currency: "RUB", earnMinor: 5000 }]);
    order.lines[0].totalMinor = 130000;
    order.itemsMinor = 130000;
    order.totalMinor = 140000;
    storage.sql.exec("UPDATE orders SET snapshot=? WHERE number=998001", JSON.stringify(order));
    storage.sql.exec(
      "INSERT OR REPLACE INTO settings(key,value) VALUES('cashback_program',?)",
      JSON.stringify({ published: { rateBps: 9000 } }),
    );
    expect(pendingCashback(storage, customer).items[0].earnMinor).toBe(6500);
    expect(
      storage.sql.exec("SELECT available_minor FROM cashback_accounts WHERE customer=?", customer).toArray(),
    ).toEqual([]);
    storage.sql.exec(
      "UPDATE cashback_orders SET state=json_set(state,'$.original.spendMinor',100) WHERE number=998001",
    );
    expect(pendingCashback(storage, customer).items[0].earnMinor).toBe(0);
    for (const status of ["cancelled", "completed"]) {
      storage.sql.exec("UPDATE orders SET status=? WHERE number=998001", status);
      expect(pendingCashback(storage, customer).items).toEqual([]);
    }
    expect(pendingCashback(storage, "telegram:other").items).toEqual([]);
    expect(storage.sql.exec("SELECT * FROM cashback_events WHERE order_number=998001").toArray()).toEqual([]);
  });
});
