import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll, expect, it, vi } from "vitest";
import { calendarDate, shopDayStart } from "../../../src/shared/datetime";
import { getAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogRequest, catalogStub, shopCatalogSql } from "../catalog/testing";
import { cashbackStatistics, statisticsInput } from "./statistics";

beforeAll(setupPlatform);
it("aggregates the full ledger in one read, includes reserves once and leaves all storage unchanged", async () => {
  const id = `cb-stat-${crypto.randomUUID()}`;
  await (await catalogRequest("live?ids=sku-01", id)).arrayBuffer();
  await runInDurableObject(catalogStub(id), (_, { storage }) => {
    storage.sql.exec("UPDATE catalog_state SET currency='RUB'");
    const now = Date.parse("2026-12-15T12:00:00Z");
    const start = shopDayStart("2026-11-16", "Europe/Moscow");
    const read = () => cashbackStatistics(storage, {}, "Europe/Moscow", now);
    expect(read()).toMatchObject({
      balanceMinor: 0,
      customers: 0,
      creditedMinor: 0,
      spentMinor: 0,
      start,
      end: now + 1,
    });
    storage.sql.exec(`INSERT INTO cashback_accounts(customer,currency,available_minor,reserved_minor,correction_minor)
      VALUES('a','RUB',10000,3000,0),('b','RUB',0,2000,0),('c','RUB',0,0,500)`);
    const events: [string, number, number, number][] = [
      ["credited", 5000, 0, start + 1],
      ["spent", 2000, 0, start + 1],
      ["credited", 700, 300, start + 1],
      ["restored", 500, 0, start + 1],
      ["released", 400, 0, start + 1],
      ["reserved", 1000, 0, start + 1],
      ["corrected", -200, 0, start + 1],
      ["correction_reversed", 100, 0, start + 1],
      ["correction_covered", 0, 300, start + 1],
      ["credited", 100, 0, start - 1],
      ["credited", 100, 0, now + 1],
      ["credited", 100, 0, now + 2000],
    ];
    for (const [i, [kind, amount, correction, at]] of events.entries())
      storage.sql.exec(
        "INSERT INTO cashback_events(customer,order_number,event_key,created_at,kind,amount_minor,correction_minor,reason) VALUES('a',1,?,?,?,?,?,'test')",
        String(i),
        at,
        kind,
        amount,
        correction,
      );
    const snapshot = () =>
      ["cashback_accounts", "cashback_events", "cashback_orders", "settings", "orders", "catalog_state"].map((table) =>
        storage.sql.exec(`SELECT * FROM ${table}`).toArray(),
      );
    const before = snapshot();
    expect(read()).toMatchObject({
      currency: "RUB",
      balanceMinor: 15000,
      customers: 2,
      creditedMinor: 5700,
      spentMinor: 2000,
    });
    expect(read()).toEqual(read());
    expect(snapshot()).toEqual(before);
    storage.sql.exec(
      "INSERT INTO cashback_events(customer,order_number,event_key,created_at,kind,amount_minor,reason) VALUES('a',1,'boundary',?,'credited',100,'test')",
      start,
    );
    expect(read().creditedMinor).toBe(5800);
    expect(cashbackStatistics(storage, { all: "true" }, "Europe/Moscow", now).creditedMinor).toBe(5900);
    expect(
      cashbackStatistics(storage, { from: "2026-12-15", through: "2026-12-15" }, "Europe/Moscow", now).creditedMinor,
    ).toBe(0);
    storage.sql.exec("UPDATE cashback_accounts SET currency='VND' WHERE customer='c'");
    expect(read).toThrow("Не удалось загрузить результаты");
    storage.sql.exec(
      "UPDATE cashback_accounts SET currency='RUB',available_minor=? WHERE customer='c'",
      Number.MAX_SAFE_INTEGER,
    );
    expect(read).toThrow("Не удалось загрузить результаты");
    storage.sql.exec("UPDATE cashback_accounts SET available_minor=0 WHERE customer='c'");
    storage.sql.exec("DELETE FROM cashback_accounts WHERE customer='a'");
    expect(read).toThrow("Не удалось загрузить результаты");
  });
});
it("uses calendar days over DST and validates the complete range before reading", async () => {
  for (const input of [
    { from: "2026-12-01" },
    { through: "2026-12-01" },
    { all: "true", from: "2026-12-01", through: "2026-12-02" },
    { from: "2026-02-30", through: "2026-12-01" },
    { from: "2026-12-03", through: "2026-12-01" },
  ])
    expect(statisticsInput.safeParse(input).success).toBe(false);
  const id = `cb-dst-${crypto.randomUUID()}`;
  await (await catalogRequest("live?ids=sku-01", id)).arrayBuffer();
  await runInDurableObject(catalogStub(id), (_, { storage }) => {
    for (const [date, hours] of [
      ["2026-03-08", 23],
      ["2026-11-01", 25],
    ] as const) {
      const r = cashbackStatistics(
        storage,
        { from: date, through: date },
        "America/New_York",
        Date.parse("2026-12-15T12:00:00Z"),
      );
      expect(r.start).toBe(shopDayStart(date, "America/New_York"));
      expect(r.end).toBe(shopDayStart(calendarDate(date, 1), "America/New_York"));
      expect(r.end - r.start).toBe(hours * 3600000);
    }
  });
});
it("checks current role, shop and feature on every GET and never returns protected aggregates on refusal", async () => {
  const id = "korzina-demo-test2",
    path = "/api/seller/cashback/statistics?store=test2";
  await env.PLATFORM.prepare("INSERT OR REPLACE INTO feature_overrides(shop_id,key,enabled) VALUES(?,'cashback',1)")
    .bind(id)
    .run();
  vi.setSystemTime(Date.now() + 30001);
  const owner = await sellerFixture(id),
    staff = await sellerFixture(id, "employee", ["publish", "payments"]);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='cashier' WHERE shop_id=? AND account_id=?")
    .bind(id, staff.accountId)
    .run();
  expect((await getAuth(path)).status).toBe(401);
  expect((await getAuth(path, staff.headers)).status).toBe(403);
  const foreign = await sellerFixture("korzina-demo-lavka");
  expect((await getAuth(path, foreign.headers)).status).toBe(403);
  const response = await getAuth(path, owner.headers);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(Object.keys(await response.json())).toEqual([
    "currency",
    "balanceMinor",
    "creditedMinor",
    "spentMinor",
    "customers",
    "start",
    "end",
    "asOf",
  ]);
  expect((await getAuth(`${path}&from=2026-12-01`, owner.headers)).status).toBe(400);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE shop_id=? AND account_id=?")
    .bind(id, staff.accountId)
    .run();
  expect((await getAuth(path, staff.headers)).status).toBe(200);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='cashier' WHERE shop_id=? AND account_id=?")
    .bind(id, staff.accountId)
    .run();
  expect((await getAuth(path, staff.headers)).status).toBe(403);
  await env.PLATFORM.prepare("UPDATE feature_overrides SET enabled=0 WHERE shop_id=? AND key='cashback'")
    .bind(id)
    .run();
  vi.setSystemTime(Date.now() + 30001);
  expect((await getAuth(path, owner.headers)).status).toBe(403);
  vi.useRealTimers();
  await shopCatalogSql("SELECT COUNT(*) FROM cashback_accounts", [], id);
});
it("keeps shops separate and counts the surviving merged account and transferred events only once", async () => {
  const ids = [`cb-merge-${crypto.randomUUID()}`, `cb-other-${crypto.randomUUID()}`];
  for (const id of ids) await (await catalogRequest("live?ids=sku-01", id)).arrayBuffer();
  await runInDurableObject(catalogStub(ids[0]), async (_, { storage }) => {
    const { mergeCashback } = await import("./merge");
    storage.sql.exec("UPDATE catalog_state SET currency='RUB'");
    storage.sql.exec(
      "INSERT INTO cashback_accounts(customer,currency,available_minor,reserved_minor) VALUES('telegram:1','RUB',10000,3000),('telegram:2','RUB',0,2000)",
    );
    storage.sql.exec(
      "INSERT INTO cashback_events(customer,order_number,event_key,created_at,kind,amount_minor,reason) VALUES('telegram:1',1,'merge-credit',0,'credited',5000,'test')",
    );
    const before = cashbackStatistics(storage, { all: "true" });
    storage.transactionSync(() => mergeCashback(storage, "telegram:1", "telegram:2"));
    const after = cashbackStatistics(storage, { all: "true" });
    expect(after).toMatchObject({
      balanceMinor: before.balanceMinor,
      creditedMinor: before.creditedMinor,
      spentMinor: before.spentMinor,
      customers: 1,
    });
  });
  await runInDurableObject(catalogStub(ids[1]), (_, { storage }) =>
    expect(cashbackStatistics(storage, { all: "true" })).toMatchObject({
      balanceMinor: 0,
      creditedMinor: 0,
      spentMinor: 0,
      customers: 0,
    }),
  );
});
