import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import { browserOrderCount, browserOrderEvent } from "./browser-notifications";
import { notificationFixture } from "./notification.testing";

beforeAll(setupPlatform);
it("ДО-17: заказ в двух группах считается один раз, фокус ничего не закрывает", async () => {
  const { number } = await notificationFixture();
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const owner = { accountId: "owner", role: "owner", permissions: [] } as const;
    const seller = { ...owner, permissions: [] };
    expect(browserOrderCount(storage, seller)).toBe(1);
    expect(browserOrderEvent(storage, number, ["newOrders", "paymentsAndReceipts"])).toMatchObject({
      kind: "new",
      number,
    });
    expect(browserOrderEvent(storage, number, ["paymentsAndReceipts"])).toMatchObject({ kind: "receipt", number });
    storage.sql.exec("UPDATE orders SET status='accepted',version=version+1 WHERE number=?", number);
    expect(browserOrderCount(storage, seller)).toBe(1);
    expect(browserOrderEvent(storage, number, ["newOrders", "paymentsAndReceipts"])).toBeUndefined();
    storage.sql.exec("UPDATE orders SET payment_status='confirmed',version=version+1 WHERE number=?", number);
    expect(browserOrderCount(storage, seller)).toBe(0);
    expect(browserOrderCount(storage, { accountId: "none", role: "employee", permissions: [] })).toBe(0);
  });
});
