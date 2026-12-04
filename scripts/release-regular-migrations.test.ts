import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { assertCompatibleMigrations } from "./release-migrations";

const directory = new URL("../server/shop/migrations/", import.meta.url);
const files = Object.fromEntries(
  readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => [name, readFileSync(new URL(name, directory), "utf8")]),
);
const previous = Object.fromEntries(Object.entries(files).filter(([name]) => name < "0044"));
const added = Object.fromEntries(Object.entries(files).filter(([name]) => name >= "0044" && name < "0046"));
const next = { ...previous, ...added };
const context = { kind: "shop" as const, candidateSha: "7e059cfe523156ed9f6c947416fa48fd9aeebf81" };

it("permits only the reviewed regular-order migration bytes for the accepted shop candidate", () => {
  expect(() => assertCompatibleMigrations(previous, next, context)).not.toThrow();
  expect(() => assertCompatibleMigrations(previous, next)).toThrow();
  expect(() => assertCompatibleMigrations(previous, next, { ...context, kind: "platform" })).toThrow();
  expect(() => assertCompatibleMigrations(previous, next, { ...context, candidateSha: "a".repeat(40) })).toThrow();
  for (const [name, sql] of Object.entries(added)) {
    expect(() => assertCompatibleMigrations(previous, { ...next, [name]: `${sql}\n` }, context)).toThrow();
    const renamed = { ...next };
    delete renamed[name];
    renamed[name.replace("regular", "other")] = sql;
    expect(() => assertCompatibleMigrations(previous, renamed, context)).toThrow();
  }
  expect(() =>
    assertCompatibleMigrations(previous, { ...next, "0046_bad.sql": "DELETE FROM orders;" }, context),
  ).toThrow();
});

it("preserves old rows and old named writes, new regular state and rebuilt projection triggers", () => {
  const db = new DatabaseSync(":memory:");
  try {
    for (const sql of Object.values(previous)) db.exec(sql);
    const insert = db.prepare(
      "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES(?,1,'new','unpaid',?)",
    );
    const snapshot = (regular = false) =>
      JSON.stringify({ currency: "RUB", totalMinor: 10000, lines: [], customerName: "Fixture", regular });
    insert.run("existing", snapshot());
    db.exec("INSERT INTO carts(customer,lines) VALUES('existing','[]')");
    db.exec("INSERT INTO sessions VALUES('local-hash','existing','guest',9999999999999)");
    db.exec("INSERT INTO settings VALUES('preserve-fixture','keep')");
    const tables = db
      .prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as { name: string }[];
    const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
    const original = tables.map(({ name }) => {
      const columns = (db.prepare(`PRAGMA table_info(${quote(name)})`).all() as { name: string }[]).map((c) => c.name);
      return {
        sql: `SELECT ${columns.map(quote).join(",")} FROM ${quote(name)} ORDER BY ${columns.map(quote).join(",")}`,
        rows: [] as unknown[],
      };
    });
    for (const table of original) table.rows = db.prepare(table.sql).all();
    for (const sql of Object.values(added)) db.exec(sql);
    for (const table of original) expect(db.prepare(table.sql).all()).toEqual(table.rows);

    // The old checkout omits every new field; both INSERT and UPDATE still work.
    insert.run("old-writer", snapshot());
    db.exec("UPDATE orders SET status='accepted',version=version+1 WHERE customer='old-writer'");
    expect(db.prepare("SELECT stage,regular,revision FROM seller_order_index WHERE number=2").get()).toEqual({
      stage: "accepted",
      regular: 0,
      revision: 1,
    });
    insert.run("regular-writer", snapshot(true));
    db.exec("UPDATE orders SET fulfillment_state='{}' WHERE number=3");
    expect(db.prepare("SELECT regular FROM seller_order_index WHERE number=3").get()).toEqual({ regular: 1 });
    db.exec(
      "INSERT INTO regular_subscriptions(customer,last_order,last_created,token) VALUES('regular-writer',3,1,'fixture-token')",
    );
    db.exec("UPDATE carts SET regular_selection='fixture' WHERE customer='existing'");
    const regular = db.prepare("SELECT * FROM regular_subscriptions").all();
    const schema = db.prepare("SELECT name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name").all();
    // Code-only rollback retains schema: old order/cart statements must preserve new state.
    insert.run("after-rollback", snapshot());
    db.exec("UPDATE orders SET status='accepted' WHERE number=4");
    db.exec("UPDATE carts SET revision=revision+1,lines='[]' WHERE customer='existing'");
    expect(db.prepare("SELECT * FROM regular_subscriptions").all()).toEqual(regular);
    expect(db.prepare("SELECT regular_selection FROM carts WHERE customer='existing'").get()).toEqual({
      regular_selection: "fixture",
    });
    expect(db.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 4 });
    expect(db.prepare("SELECT regular FROM seller_order_index WHERE number=4").get()).toEqual({ regular: 0 });
    expect(db.prepare("SELECT name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name").all()).toEqual(schema);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});
