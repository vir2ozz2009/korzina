import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import type { CartCommandInput } from "../../../src/shared/contracts/cart";
import { setupPlatform } from "../../testing/platform";
import { changeCart, readCart } from "../cart/service";
import { catalogSql, catalogStub } from "../catalog/testing";

beforeAll(setupPlatform);
it("КБ-04/16: выбор хранится, максимум не повышается, пересчёт бонусов не требует отдельного принятия", async () => {
  const subject = "telegram:cashback-cart";
  await catalogSql("UPDATE catalog_state SET currency='RUB'");
  await catalogSql("UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=20 WHERE id='sku-01'");
  await catalogSql(
    "INSERT INTO settings(key,value) VALUES('cashback_program',?)",
    JSON.stringify({
      revision: 1,
      status: "active",
      draft: { rateBps: 500, limitBps: 2000 },
      published: { rateBps: 500, limitBps: 2000 },
    }),
  );
  await catalogSql(
    "INSERT INTO cashback_accounts(customer,currency,available_minor,reserved_minor,correction_minor,revision) VALUES(?,'RUB',35000,0,0,1)",
    subject,
  );
  await runInDurableObject(catalogStub(), (_instance, ctx) => {
    const source = {
      id: "korzina-demo-lavka",
      mediaOrigin: "https://demo.korzina.app",
      promotions: true,
      cashback: true,
    };
    const send = (input: CartCommandInput) =>
      changeCart(ctx.storage, subject, source, input, { key: crypto.randomUUID(), fingerprint: crypto.randomUUID() });
    const added = send({ variantId: "sku-01", quantity: 1, expectedRevision: 0 });
    expect(added.cashback).toMatchObject({ maximumMinor: 20000, earnMinor: 5000 });
    const spent = send({
      cashback: { mode: "spend", amountMinor: null, withoutDiscounts: false },
      expectedRevision: added.revision,
    });
    expect(spent).toMatchObject({
      totalMinor: 80000,
      cashback: { spendMinor: 20000, earnMinor: 0, needsConfirmation: false },
    });
    expect(readCart(ctx.storage, subject, source)).toMatchObject({
      totalMinor: 80000,
      cashback: { spendMinor: 20000 },
    });
    const kept = send({ personalOfferId: null, expectedRevision: spent.revision });
    expect(kept).toMatchObject({ totalMinor: 80000, cashback: { spendMinor: 20000, earnMinor: 0 } });
    const doubled = send({ variantId: "sku-01", quantity: 2, expectedRevision: kept.revision });
    expect(doubled.cashback?.spendMinor).toBe(20000);
    ctx.storage.sql.exec(
      "UPDATE cashback_accounts SET available_minor=10000,revision=revision+1 WHERE customer=?",
      subject,
    );
    const changed = readCart(ctx.storage, subject, source);
    expect(changed.cashback).toMatchObject({ spendMinor: 10000, needsConfirmation: false });
    const confirmed = send({
      cashback: { mode: "spend", amountMinor: 10000, withoutDiscounts: false },
      confirmCashback: true,
      expectedRevision: changed.revision,
    });
    expect(confirmed.cashback?.needsConfirmation).toBe(false);
    expect(readCart(ctx.storage, "guest:other", source).cashback).toBeUndefined();
  });
});

it("B1-CB-01: старые команды сохраняют акционную цену; старая корзина нормализуется, off сохраняется", async () => {
  const subject = "telegram:112233";
  await catalogSql("UPDATE catalog_state SET currency='RUB'");
  await catalogSql("UPDATE variants SET price_minor=100000,old_price_minor=120000,stock=20 WHERE id='sku-02'");
  await catalogSql(
    "INSERT OR REPLACE INTO settings(key,value) VALUES('cashback_program',?)",
    JSON.stringify({ revision: 1, status: "active", draft: null, published: { rateBps: 500, limitBps: 2000 } }),
  );
  await catalogSql(
    "UPDATE settings SET value=? WHERE key='fulfillment'",
    JSON.stringify({ delivery: { mode: "text", tariff: { kind: "fixed", feeMinor: 10000 } }, requiredDetails: [] }),
  );
  await catalogSql("INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',35000)", subject);
  await runInDurableObject(catalogStub(), (_instance, ctx) => {
    const source = {
      id: "korzina-demo-lavka",
      mediaOrigin: "https://demo.korzina.app",
      promotions: true,
      cashback: true,
      maps: true,
    };
    const send = (input: CartCommandInput) =>
      changeCart(ctx.storage, subject, source, input, { key: crypto.randomUUID(), fingerprint: JSON.stringify(input) });
    const added = send({ variantId: "sku-02", quantity: 1, expectedRevision: 0 });
    ctx.storage.sql.exec(
      "UPDATE carts SET receiving=? WHERE customer=?",
      JSON.stringify({ receiving: { mode: "delivery", address: "Учебная,1" } }),
      subject,
    );
    const saved = ctx.storage.sql
      .exec("SELECT revision,lines,cashback_selection FROM carts WHERE customer=?", subject)
      .one();
    const comparison = send({ cashbackCompare: true, expectedRevision: added.revision });
    expect(comparison.cashbackAlternative).toMatchObject({
      beforeMinor: 110000,
      afterMinor: 90000,
      cart: { cashback: { spendMinor: 20000, earnMinor: 0 } },
    });
    expect(
      ctx.storage.sql.exec("SELECT revision,lines,cashback_selection FROM carts WHERE customer=?", subject).one(),
    ).toEqual(saved);
    let chosen = send({
      cashback: { mode: "spend", amountMinor: 20000, withoutDiscounts: true },
      expectedRevision: added.revision,
    });
    expect(chosen).toMatchObject({ totalMinor: 80000, cashback: { withoutDiscounts: false, spendMinor: 20000 } });
    const accrual = send({
      cashback: { mode: "earn", amountMinor: null, withoutDiscounts: true },
      expectedRevision: chosen.revision,
    });
    expect(accrual).toMatchObject({
      totalMinor: 100000,
      cashback: { withoutDiscounts: false, spendMinor: 0, earnMinor: 5000 },
    });
    chosen = send({
      cashback: { mode: "spend", amountMinor: 20000, withoutDiscounts: true },
      expectedRevision: accrual.revision,
    });
    const off = { ...source, cashback: false };
    const unavailable = readCart(ctx.storage, subject, off);
    expect(unavailable.cashbackUnavailable).toBe(true);
    const reset = changeCart(
      ctx.storage,
      subject,
      off,
      {
        cashback: { mode: "earn", amountMinor: null, withoutDiscounts: false },
        expectedRevision: unavailable.revision,
      },
      { key: crypto.randomUUID(), fingerprint: "reset" },
    );
    expect(reset).toMatchObject({ totalMinor: 100000 });
    expect(reset.review).toBeUndefined();
    expect(readCart(ctx.storage, subject, off).review).toBeUndefined();
    // A pre-release selection must retain its requested amount and restore ordinary discounts.
    ctx.storage.sql.exec(
      "UPDATE carts SET cashback_selection=? WHERE customer=?",
      JSON.stringify({ selection: { mode: "spend", amountMinor: 10000, withoutDiscounts: true }, accepted: "old" }),
      subject,
    );
    expect(readCart(ctx.storage, subject, source)).toMatchObject({
      totalMinor: 90000,
      cashback: { withoutDiscounts: false, spendMinor: 10000, requestedMinor: 10000 },
    });
  });
});
