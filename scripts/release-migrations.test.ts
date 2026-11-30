import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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
    "ALTER TABLE orders ADD COLUMN note TEXT;",
    "ALTER TABLE orders ADD COLUMN note TEXT NOT NULL;",
    "CREATE UNIQUE INDEX idx ON orders(amount);",
    "CREATE TRIGGER t AFTER INSERT ON orders BEGIN DELETE FROM orders; END;",
  ])
    expect(() => assertCompatibleMigrations(old, { ...old, "0001_bad.sql": sql })).toThrow();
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
