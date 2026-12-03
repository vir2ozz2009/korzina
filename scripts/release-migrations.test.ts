import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { assertCompatibleJournals, assertCompatibleMigrations, compareMigrationRevisions } from "./release-migrations";

const old = { "0000_initial.sql": "CREATE TABLE orders (id INTEGER PRIMARY KEY, amount INTEGER NOT NULL);" };

it("permits additive migrations while old code can still read and write existing orders", () => {
  const next = {
    ...old,
    "0001_add.sql": "CREATE TABLE extra (id INTEGER PRIMARY KEY); CREATE INDEX extra_id ON extra(id);",
  };
  expect(() => assertCompatibleMigrations(old, next)).not.toThrow();
  const db = new DatabaseSync(":memory:");
  db.exec(old["0000_initial.sql"]);
  db.exec("INSERT INTO orders VALUES (1, 500)");
  db.exec(next["0001_add.sql"]);
  db.exec("INSERT INTO orders VALUES (2, 900)");
  expect(db.prepare("SELECT id, amount FROM orders ORDER BY id").all()).toEqual([
    { id: 1, amount: 500 },
    { id: 2, amount: 900 },
  ]);
  db.close();
});

it("compares both migration histories at immutable Git revisions", () => {
  const dir = mkdtempSync(join(tmpdir(), "release-schema-"));
  try {
    const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
    git("init", "-q");
    git("config", "user.name", "Test");
    git("config", "user.email", "test@example.invalid");
    for (const kind of ["shop", "platform"]) {
      const path = join(dir, "server", kind, "migrations");
      mkdirSync(join(path, "meta"), { recursive: true });
      writeFileSync(join(path, "0000_initial.sql"), old["0000_initial.sql"]);
      writeFileSync(
        join(path, "meta", "_journal.json"),
        JSON.stringify({ version: "7", dialect: "sqlite", entries: [{ idx: 0, tag: "0000_initial", when: 1 }] }),
      );
    }
    git("add", ".");
    git("commit", "-qm", "initial");
    const a = git("rev-parse", "HEAD");
    writeFileSync(join(dir, "server/shop/migrations/0000_initial.sql"), "DROP TABLE orders;");
    git("commit", "-qam", "rewrite");
    const b = git("rev-parse", "HEAD");
    expect(() => compareMigrationRevisions(a, a, dir)).not.toThrow();
    expect(() => compareMigrationRevisions(a, b, dir)).toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("rejects rewritten history and migrations that can break old writes or lose data", () => {
  expect(() => assertCompatibleMigrations(old, { ...old, "0000_initial.sql": "DROP TABLE orders;" })).toThrow();
  expect(() => assertCompatibleMigrations(old, {})).toThrow();
  for (const sql of [
    "DROP TABLE orders;",
    "DELETE FROM orders;",
    "ALTER TABLE orders DROP COLUMN amount;",
    "ALTER TABLE orders ADD COLUMN note TEXT NOT NULL;",
    "CREATE UNIQUE INDEX idx ON orders(amount);",
    "CREATE TRIGGER t AFTER INSERT ON orders BEGIN DELETE FROM orders; END;",
  ])
    expect(() => assertCompatibleMigrations(old, { ...old, "0001_bad.sql": sql })).toThrow();
});

it("accepts the unchanged cashback 0039 migration", () => {
  const sql = readFileSync(new URL("../server/shop/migrations/0039_cashback.sql", import.meta.url), "utf8");
  const previous = { ...old, "0001_cart.sql": "CREATE TABLE carts(customer TEXT);" };
  expect(() => assertCompatibleMigrations(previous, { ...previous, "0039_cashback.sql": sql })).not.toThrow();
});

it("preserves existing rows and named old writes with a constant NOT NULL default", () => {
  const sql = "ALTER TABLE orders ADD note TEXT NOT NULL DEFAULT 'pending';";
  assertCompatibleMigrations(old, { ...old, "0001_add.sql": sql });
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(old["0000_initial.sql"]);
    db.exec("INSERT INTO orders(id,amount) VALUES(1,500)");
    db.exec(sql);
    db.exec("INSERT INTO orders(id,amount) VALUES(2,900)");
    expect(db.prepare("SELECT * FROM orders ORDER BY id").all()).toEqual([
      { id: 1, amount: 500, note: "pending" },
      { id: 2, amount: 900, note: "pending" },
    ]);
  } finally {
    db.close();
  }
});

it.each([
  "ALTER TABLE orders ADD note TEXT;",
  'ALTER TABLE "orders" ADD COLUMN `note` TEXT;',
  "ALTER TABLE orders ADD count INTEGER NOT NULL DEFAULT 0;",
  "ALTER TABLE orders ADD count INTEGER DEFAULT -2 NOT NULL;",
  "ALTER TABLE orders ADD ratio REAL NOT NULL DEFAULT 1.5e2;",
  "ALTER TABLE orders ADD note TEXT NOT NULL DEFAULT 'it''s safe';",
  "ALTER TABLE orders ADD flag INTEGER NOT NULL DEFAULT TRUE;",
  "ALTER TABLE orders ADD note TEXT DEFAULT NULL;",
  "ALTER TABLE orders ADD data BLOB NOT NULL DEFAULT X'00ff';",
  "CREATE TABLE extra(id INTEGER); CREATE UNIQUE INDEX idx ON extra(id);",
  'CREATE TABLE "Extra"(id INTEGER); CREATE UNIQUE INDEX idx ON `extra`(id);',
])("permits only the approved additive form: %s", (sql) => {
  expect(() => assertCompatibleMigrations(old, { ...old, "0001_add.sql": sql })).not.toThrow();
});

it.each([
  "CREATE UNIQUE INDEX idx ON orders(amount);",
  "CREATE UNIQUE INDEX idx ON extra(id); CREATE TABLE extra(id INTEGER);",
  "ALTER TABLE orders ADD note TEXT NOT NULL;",
  "ALTER TABLE orders ADD note TEXT NOT NULL DEFAULT NULL;",
  "ALTER TABLE orders ADD note TEXT DEFAULT CURRENT_TIMESTAMP;",
  "ALTER TABLE orders ADD note TEXT DEFAULT (random());",
  "ALTER TABLE orders ADD note TEXT REFERENCES other(id);",
  "ALTER TABLE orders ADD note TEXT PRIMARY KEY;",
  "ALTER TABLE orders ADD note TEXT UNIQUE;",
  "ALTER TABLE orders ADD note TEXT CHECK(length(note)>0);",
  "ALTER TABLE orders ADD note TEXT GENERATED ALWAYS AS (amount);",
  "ALTER TABLE orders ADD note TEXT; DROP TABLE orders;",
  "ALTER TABLE orders RENAME COLUMN amount TO total;",
  "ALTER TABLE orders RENAME TO purchases;",
  "ALTER TABLE orders DROP COLUMN amount;",
  "CREATE TABLE extra(id INTEGER); CREATE UNIQUE INDEX idx ON orders(amount);",
  "ALTER TABLE orders ADD note TEXT DEFAULT 'ok' REFERENCES other(id);",
])("keeps destructive, constraining and nonconstant SQL forbidden: %s", (sql) => {
  expect(() => assertCompatibleMigrations(old, { ...old, "0001_bad.sql": sql })).toThrow();
});

it("does not carry new-table permission into the next migration", () => {
  expect(() =>
    assertCompatibleMigrations(old, {
      ...old,
      "0001_add.sql": "CREATE TABLE extra(id INTEGER);",
      "0002_index.sql": "CREATE UNIQUE INDEX idx ON extra(id);",
    }),
  ).toThrow();
});

it("requires the existing migration journal to remain an exact prefix", () => {
  const previous = { version: "7", dialect: "sqlite", entries: [{ idx: 0, tag: "0000_initial", when: 1 }] };
  const next = { ...previous, entries: [...previous.entries, { idx: 1, tag: "0001_add", when: 2 }] };
  expect(() =>
    assertCompatibleJournals(previous, next, old, { ...old, "0001_add.sql": "CREATE TABLE t (id INTEGER);" }),
  ).not.toThrow();
  expect(() =>
    assertCompatibleJournals(previous, { ...next, entries: [{ ...previous.entries[0], when: 2 }] }, old, old),
  ).toThrow();
  expect(() =>
    assertCompatibleJournals(previous, previous, old, { ...old, "0001_add.sql": "CREATE TABLE t (id INTEGER);" }),
  ).toThrow();
});
