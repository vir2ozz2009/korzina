import { runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { catalogRequest, catalogStub } from "../catalog/testing";
import { readCashbackAccount, reserveCashback } from "./ledger";

it("КБ-08: последнее доступное покрывает лишь один резерв, не создаёт счёт при чтении", async () => {
  const shop = `cashback-${crypto.randomUUID()}`;
  await (await catalogRequest("live?ids=sku-01", shop)).arrayBuffer();
  await runInDurableObject(catalogStub(shop), (_instance, ctx) => {
    const { storage } = ctx;
    expect(readCashbackAccount(storage, "telegram:1", "RUB").availableMinor).toBe(0);
    expect(storage.sql.exec("SELECT customer FROM cashback_accounts").toArray()).toHaveLength(0);
    storage.sql.exec(
      "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES('telegram:1','RUB',20000)",
    );
    const bonus = {
      programRevision: 1,
      rateBps: 500,
      limitBps: 2000,
      mode: "spend" as const,
      spendMinor: 15000,
      earnMinor: 0,
      units: [
        {
          id: "sku:0",
          variantId: "sku",
          unitIndex: 0,
          goodsMinor: 75000,
          spendMinor: 15000,
          moneyMinor: 60000,
          eligible: true,
        },
      ],
    };
    storage.transactionSync(() => reserveCashback(storage, "telegram:1", 1, bonus, "RUB"));
    expect(() => storage.transactionSync(() => reserveCashback(storage, "telegram:1", 2, bonus, "RUB"))).toThrow();
    expect(readCashbackAccount(storage, "telegram:1", "RUB")).toMatchObject({
      availableMinor: 5000,
      reservedMinor: 15000,
    });
    expect(storage.sql.exec("SELECT number FROM cashback_orders").toArray()).toHaveLength(1);
  });
});
