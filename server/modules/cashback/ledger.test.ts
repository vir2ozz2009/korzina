import { runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { catalogRequest, catalogStub } from "../catalog/testing";
import { readCashbackAccount, reserveCashback } from "./ledger";
import { readCashbackOrder, writeCashbackOrder } from "./state";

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

it("50×999: финансовый снимок и обработанные доли сохраняются в реальном SQLite ниже лимита строки", async () => {
  const shop = `cashback-large-${crypto.randomUUID()}`;
  await (await catalogRequest("live?ids=sku-01", shop)).arrayBuffer();
  await runInDurableObject(catalogStub(shop), (_instance, ctx) =>
    ctx.storage.transactionSync(() => {
      const { storage } = ctx;
      const units = Array.from({ length: 50 }, (_, row) =>
        Array.from({ length: 999 }, (_, unitIndex) => ({
          id: `${"v".repeat(120)}${row}:${unitIndex}`,
          variantId: `${"v".repeat(120)}${row}`,
          unitIndex,
          goodsMinor: 5,
          spendMinor: 2,
          moneyMinor: 3,
          eligible: true,
        })),
      ).flat();
      const snapshot = {
        programRevision: 1,
        rateBps: 500,
        limitBps: 10000,
        mode: "spend" as const,
        spendMinor: 99900,
        earnMinor: 0,
        units,
      };
      storage.sql.exec(
        "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES('telegram:1','VND',99900)",
      );
      reserveCashback(storage, "telegram:1", 1, snapshot, "VND");
      const saved = readCashbackOrder(storage, 1);
      expect(saved?.state.original.units).toHaveLength(49950);
      if (!saved) throw new Error("Missing financial snapshot");
      const ids = units.map(({ id }) => id);
      saved.state.removed = ids;
      saved.state.bonusReturned = ids;
      saved.state.refunds = {
        bucket: { ids: ids.toReversed(), spendMinor: 99900, moneyMinor: 149850, returnedMinor: 149850 },
      };
      writeCashbackOrder(storage, 1, saved.state);
      expect(
        storage.sql
          .exec<{ bytes: number }>("SELECT length(CAST(state AS BLOB)) AS bytes FROM cashback_orders WHERE number=1")
          .one().bytes,
      ).toBeLessThan(1000000);
      expect(readCashbackOrder(storage, 1)?.state.refunds.bucket.ids).toHaveLength(49950);
    }),
  );
});
