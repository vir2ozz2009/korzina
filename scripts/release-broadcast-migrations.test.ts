import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { assertCompatibleMigrations, compareMigrationRevisions } from "./release-migrations";

const oldSha = "6252a1f3be751018df25d4fb9f8748c056f1417b";
const unsafeSha = "3688aeb9f589e5ab6a3e82cb547fdb682f7af3f1";
const directory = "server/shop/migrations/";
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" });
const previous = Object.fromEntries(
  git("ls-tree", "-r", "--name-only", oldSha, directory)
    .trim()
    .split("\n")
    .filter((path) => path.endsWith(".sql"))
    .map((path) => [path.slice(directory.length), git("show", `${oldSha}:${path}`)]),
);
const schema = "0055_telegram_broadcasts.sql";
const retention = "0056_broadcast_photo_retention.sql";
const read = (name: string) => readFileSync(directory + name, "utf8");
const files: Record<string, string> = { ...previous, [schema]: read(schema), [retention]: read(retention) };
const context = { kind: "shop" as const, candidateSha: "a".repeat(40) };
const oldCleanup = git("show", `${oldSha}:server/modules/media/cleanup.ts`);
const cleanupSql = /`(SELECT settings.value AS shop,[\s\S]+?LIMIT \?)`/.exec(oldCleanup)?.[1];
if (!cleanupSql) throw new Error("Нет запроса очистки предыдущей Prod-версии");

it("keeps the unprotected accepted candidate blocked and permits only the reviewed shop schema/retention pair", () => {
  expect(() => compareMigrationRevisions(oldSha, unsafeSha, process.cwd())).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, context)).not.toThrow();
  expect(() => assertCompatibleMigrations(previous, files)).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, kind: "platform" })).toThrow();
  expect(() => assertCompatibleMigrations(previous, { ...previous, [schema]: files[schema] }, context)).toThrow();
  for (const name of [schema, retention])
    expect(() => assertCompatibleMigrations(previous, { ...files, [name]: `${files[name]}\n` }, context)).toThrow();
  expect(() =>
    assertCompatibleMigrations(previous, { ...files, "0057_bad.sql": "DELETE FROM orders;" }, context),
  ).toThrow();
  expect(() =>
    assertCompatibleMigrations(
      previous,
      { ...files, "0057_bad.sql": "CREATE TRIGGER bad AFTER INSERT ON broadcasts BEGIN DELETE FROM orders; END;" },
      context,
    ),
  ).toThrow();
});

it("preserves old rows/writes and broadcast photos when rolling back to the actual previous cleanup", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=ON;");
    for (const sql of Object.values(previous)) db.exec(sql);
    db.exec(`
      INSERT INTO settings VALUES('shop_id','fixture-shop');
      INSERT INTO settings VALUES('preserve-fixture','keep');
      INSERT INTO sessions VALUES('fixture-session','fixture-buyer','guest',9999999999999);
      INSERT INTO carts(customer,lines) VALUES('fixture-buyer','[]');
    `);
    const order = db.prepare(
      "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES(?,1,'new','unpaid',?)",
    );
    const snapshot = JSON.stringify({ currency: "RUB", totalMinor: 10000, lines: [], customerName: "Fixture" });
    order.run("before-release", snapshot);
    const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
    const tables = db
      .prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all() as {
      name: string;
    }[];
    const original = tables.map(({ name }) => {
      const columns = (db.prepare(`PRAGMA table_info(${quote(name)})`).all() as { name: string }[]).map((c) => c.name);
      const sql = `SELECT ${columns.map(quote).join(",")} FROM ${quote(name)} ORDER BY ${columns.map(quote).join(",")}`;
      return { sql, rows: db.prepare(sql).all() };
    });
    db.exec(files[schema]);
    db.exec(files[retention]);
    for (const table of original) expect(db.prepare(table.sql).all()).toEqual(table.rows);
    db.exec(`
      INSERT INTO media(id,owner,purpose,status,ready,bytes,mime,request_key,fingerprint,created_at)
        VALUES('photo','seller:fixture','broadcast','attached',1,100,'image/webp','photo-key','photo-fingerprint',1);
      INSERT INTO broadcasts(id,actor,fingerprint,message,bot,photo_id,total,created_at,retire_at,delivered)
        VALUES('broadcast','fixture','fingerprint','{}','fixture-bot','photo',1,1,9999999999999,1);
      INSERT INTO broadcast_receipts(broadcast,chat,message_id,sent_at) VALUES('broadcast','fixture-chat',1,1);
    `);
    // The previous media action schedules deletion in 30 days. Its cleanup must
    // never remove the external file before a FK failure on the retained row.
    db.exec("UPDATE media SET status='deleted',expires_at=12345 WHERE id='photo'");
    expect(db.prepare(cleanupSql).all(12345, 50)).toEqual([]);
    expect(db.prepare("SELECT status,expires_at FROM media WHERE id='photo'").get()).toEqual({
      status: "attached",
      expires_at: null,
    });
    order.run("after-code-rollback", snapshot);
    db.exec("UPDATE orders SET status='accepted' WHERE customer='after-code-rollback'");
    db.exec("UPDATE carts SET revision=revision+1 WHERE customer='fixture-buyer'");
    expect(db.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 2 });
    expect(db.prepare("SELECT value FROM settings WHERE key='preserve-fixture'").get()).toEqual({ value: "keep" });
    expect(db.prepare("SELECT token_hash FROM sessions").all()).toEqual([{ token_hash: "fixture-session" }]);
    expect(db.prepare("SELECT photo_id,delivered FROM broadcasts").get()).toEqual({ photo_id: "photo", delivered: 1 });
    expect(db.prepare("SELECT message_id FROM broadcast_receipts").get()).toEqual({ message_id: 1 });
    db.exec("DELETE FROM broadcast_receipts; DELETE FROM broadcasts;");
    db.exec("UPDATE media SET status='deleted',expires_at=12345 WHERE id='photo'");
    expect(db.prepare(cleanupSql).all(12345, 50)).toEqual([{ shop: "fixture-shop", id: "photo" }]);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});
