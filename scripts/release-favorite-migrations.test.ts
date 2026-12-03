import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { assertCompatibleMigrations } from "./release-migrations";

const old = { "0000_initial.sql": "CREATE TABLE orders (id INTEGER PRIMARY KEY, amount INTEGER NOT NULL);" };

it("allows backfill, repair and partial indexes only on tables created earlier in the same release", () => {
  const next = {
    ...old,
    "0001_new.sql":
      "CREATE TABLE extra(id INTEGER PRIMARY KEY,amount INTEGER); INSERT INTO extra(id,amount) SELECT id,amount FROM orders;",
    "0002_repair.sql":
      "ALTER TABLE extra ADD uncertain INTEGER; UPDATE extra AS p SET amount=0 WHERE p.amount<0; CREATE INDEX extra_partial ON extra(amount) WHERE amount>0; WITH source AS (SELECT id,amount FROM orders) INSERT INTO extra(id,amount) SELECT * FROM source WHERE true ON CONFLICT(id) DO UPDATE SET amount=excluded.amount;",
  };
  expect(() => assertCompatibleMigrations(old, next)).not.toThrow();
  // The same table is protected once it belongs to the previous release.
  expect(() => assertCompatibleMigrations({ ...old, "0001_new.sql": next["0001_new.sql"] }, next)).toThrow();
});

it.each([
  "INSERT INTO orders VALUES(1,500);",
  "UPDATE orders AS p SET amount=0;",
  "WITH c AS (SELECT 1) UPDATE orders SET amount=0;",
  "WITH c AS (SELECT 1) INSERT INTO orders VALUES(1,0) ON CONFLICT(id) DO UPDATE SET amount=0;",
  "CREATE INDEX partial_old ON orders(amount) WHERE amount>0;",
  "CREATE UNIQUE INDEX partial_new ON extra(amount) WHERE amount>0;",
  "INSERT INTO extra VALUES(1,0); DELETE FROM orders;",
  "UPDATE extra SET amount=0; UPDATE orders SET amount=0;",
  "INSERT OR REPLACE INTO extra VALUES(1,0);",
  "WITH c AS (SELECT 1) INSERT OR REPLACE INTO extra VALUES(1,0);",
  "WITH c AS (SELECT 1) DELETE FROM extra;",
  "ATTACH DATABASE ':memory:' AS other;",
  "PRAGMA writable_schema=ON;",
  "CREATE TRIGGER change_old AFTER INSERT ON extra BEGIN UPDATE orders SET amount=0; END;",
  "UPDATE extra SET amount=load_extension('extension');",
  "INSERT INTO extra VALUES(1,0); /* unclosed",
  "INSERT INTO extra VALUES(1,'unclosed);",
])("rejects old-table writes, delete/replace, unpinned triggers and SQL escapes: %s", (sql) => {
  expect(() =>
    assertCompatibleMigrations(old, {
      ...old,
      "0001_new.sql": "CREATE TABLE extra(id INTEGER PRIMARY KEY,amount INTEGER);",
      "0002_bad.sql": sql,
    }),
  ).toThrow();
});

it("does not treat quoted/commented SQL as an authorization boundary", () => {
  expect(() =>
    assertCompatibleMigrations(old, {
      ...old,
      "0001_new.sql":
        "CREATE TABLE extra(id INTEGER PRIMARY KEY,note TEXT); -- ; UPDATE orders SET amount=0\n INSERT INTO extra VALUES(1,'literal; -- not a statement'); /* ; */ UPDATE extra SET note='it''s safe';",
    }),
  ).not.toThrow();
  expect(() =>
    assertCompatibleMigrations(old, {
      ...old,
      "0001_new.sql":
        "CREATE TABLE extra(id INTEGER PRIMARY KEY,note TEXT); INSERT INTO extra VALUES(1,'literal;'); /* comment */ UPDATE \"orders\" SET amount=0;",
    }),
  ).toThrow();
});

it("pins the platform 0014 exception to exact filename, bytes, namespace and candidate SHA", () => {
  const name = "0014_favorite_product_reset.sql";
  const sql = readFileSync(new URL(`../server/platform/migrations/${name}`, import.meta.url), "utf8");
  const previous = { "0000_initial.sql": "CREATE TABLE feature_overrides(shop_id TEXT,key TEXT,enabled INTEGER);" };
  const candidateSha = "6f43fdfb6e6ff295949a348b40fe1c2b38e6a79d";
  const context = { kind: "platform" as const, candidateSha };
  expect(() => assertCompatibleMigrations(previous, { ...previous, [name]: sql }, context)).not.toThrow();
  expect(() => assertCompatibleMigrations(previous, { ...previous, [name]: sql })).toThrow();
  expect(() =>
    assertCompatibleMigrations(previous, { ...previous, [name]: sql }, { ...context, kind: "shop" }),
  ).toThrow();
  expect(() =>
    assertCompatibleMigrations(previous, { ...previous, [name]: sql }, { ...context, candidateSha: "a".repeat(40) }),
  ).toThrow();
  expect(() => assertCompatibleMigrations(previous, { ...previous, [name]: `${sql}\n` }, context)).toThrow();
  expect(() => assertCompatibleMigrations(previous, { ...previous, "0014_other.sql": sql }, context)).toThrow();
});

it("platform 0014 preserves all old columns and named old writes while changing only reset_revision", () => {
  const sql = readFileSync(
    new URL("../server/platform/migrations/0014_favorite_product_reset.sql", import.meta.url),
    "utf8",
  );
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(
      "CREATE TABLE feature_overrides(shop_id TEXT,key TEXT,enabled INTEGER,PRIMARY KEY(shop_id,key)); INSERT INTO feature_overrides VALUES('one','favoriteProduct',0),('two','favoriteProduct',1),('three','cashback',0);",
    );
    const before = db.prepare("SELECT shop_id,key,enabled FROM feature_overrides ORDER BY shop_id").all();
    db.exec(sql);
    expect(db.prepare("SELECT shop_id,key,enabled FROM feature_overrides ORDER BY shop_id").all()).toEqual(before);
    expect(db.prepare("SELECT reset_revision FROM feature_overrides WHERE shop_id='one'").get()).toEqual({
      reset_revision: 1,
    });
    db.exec(
      "INSERT INTO feature_overrides(shop_id,key,enabled) VALUES('four','favoriteProduct',0); UPDATE feature_overrides SET enabled=0 WHERE shop_id='two';",
    );
    expect(db.prepare("SELECT reset_revision FROM feature_overrides WHERE shop_id IN ('two','four')").all()).toEqual([
      { reset_revision: 1 },
      { reset_revision: 1 },
    ]);
    expect(db.prepare("SELECT reset_revision FROM feature_overrides WHERE shop_id='three'").get()).toEqual({
      reset_revision: 0,
    });
  } finally {
    db.close();
  }
});
