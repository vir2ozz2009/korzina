import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { assertCompatibleMigrations, compareMigrationRevisions } from "./release-migrations";

const oldSha = "caa83d0acf96b624ff43f52bf089f859fcc8af18";
const candidateSha = "95031ddeca08eb91d4e5071355f390cd2732ea51";
const directory = "server/shop/migrations/";
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" });
const files = Object.fromEntries(
  git("ls-tree", "-r", "--name-only", candidateSha, directory)
    .trim()
    .split("\n")
    .filter((path) => path.endsWith(".sql"))
    .map((path) => [path.slice(directory.length), git("show", `${candidateSha}:${path}`)]),
);
const name = "0058_r5_chat_read.sql";
const previous = Object.fromEntries(Object.entries(files).filter(([path]) => path !== name));
const context = { kind: "shop" as const, candidateSha };

it("compares the exact current Prod and accepted R5 revisions", () => {
  expect(() => compareMigrationRevisions(oldSha, candidateSha, process.cwd())).not.toThrow();
});

it("permits only the exact accepted R5 migration bytes, filename, namespace and SHA", () => {
  expect(() => assertCompatibleMigrations(previous, files, context)).not.toThrow();
  expect(() => assertCompatibleMigrations(previous, files)).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, kind: "platform" })).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, candidateSha: "a".repeat(40) })).toThrow();
  for (const sql of [`${files[name]}\n`, `${files[name]}\nDELETE FROM orders;`])
    expect(() => assertCompatibleMigrations(previous, { ...files, [name]: sql }, context)).toThrow();
  expect(() => assertCompatibleMigrations(previous, { ...previous, "0058_other.sql": files[name] }, context)).toThrow();
  expect(() =>
    assertCompatibleMigrations(previous, { ...files, "0059_bad.sql": "DELETE FROM orders;" }, context),
  ).toThrow();
});

it("preserves all old columns and supports old order/chat writes after code rollback", () => {
  const db = new DatabaseSync(":memory:");
  try {
    for (const sql of Object.values(previous)) db.exec(sql);
    const order = db.prepare(
      "INSERT INTO orders(customer,created_at,status,payment_status,snapshot,fulfillment_state) VALUES(?,100,?,'unpaid',?,?)",
    );
    const snapshot = JSON.stringify({ currency: "RUB", totalMinor: 10000, lines: [], receiving: { mode: "pickup" } });
    const work = JSON.stringify({ debtMinor: 300, timeChange: { status: "pending", by: "seller" } });
    order.run("active", "accepted", snapshot, work);
    order.run("closed", "completed", snapshot, "{}");
    const event = db.prepare(
      "INSERT INTO buyer_order_events(order_number,actor,event,created_at,details) VALUES(?,'fixture',?,?,?)",
    );
    event.run(1, "chat.seller", 200, '{"text":"keep history"}');
    event.run(1, "chat.buyer", 210, '{"text":"keep reply"}');
    event.run(2, "order.complete", 300, "{}");
    db.exec("INSERT INTO carts(customer,lines) VALUES('active','[]')");
    db.exec("INSERT INTO sessions VALUES('local-hash','active','guest',9999999999999)");
    db.exec("INSERT INTO settings VALUES('preserve-fixture','keep')");
    const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
    const tables = db
      .prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all() as {
      name: string;
    }[];
    const originals = tables.map(({ name }) => {
      const columns = (db.prepare(`PRAGMA table_info(${quote(name)})`).all() as { name: string }[]).map((c) => c.name);
      const sql = `SELECT ${columns.map(quote).join(",")} FROM ${quote(name)} ORDER BY ${columns.map(quote).join(",")}`;
      return { sql, rows: db.prepare(sql).all() };
    });
    db.exec(files[name]);
    for (const table of originals) expect(db.prepare(table.sql).all()).toEqual(table.rows);
    expect(
      db.prepare("SELECT customer,completed_at,stage,debt,time_waiting FROM order_chat ORDER BY order_number").all(),
    ).toEqual([
      { customer: "active", completed_at: null, stage: "accepted", debt: 300, time_waiting: 1 },
      { customer: "closed", completed_at: 300, stage: "completed", debt: 0, time_waiting: 0 },
    ]);
    // A code-only rollback retains the expanded schema. Legacy named writes and
    // /read updates must still work and keep the new projection synchronized.
    order.run("after-rollback", "placed", snapshot, "{}");
    event.run(3, "chat.buyer", 400, '{"text":"legacy writer"}');
    db.exec("UPDATE orders SET status='ready',version=version+1 WHERE number=3");
    expect(db.prepare("SELECT customer,stage,seller_unread FROM order_chat WHERE order_number=3").get()).toEqual({
      customer: "after-rollback",
      stage: "ready",
      seller_unread: 1,
    });
    db.exec("UPDATE order_chat SET seller_seen=999,seller_unread=0 WHERE order_number=3");
    expect(db.prepare("SELECT value FROM settings WHERE key='seller_chat_unread'").get()).toEqual({ value: "1" });
    event.run(3, "order.complete", 500, "{}");
    db.exec("UPDATE orders SET status='completed' WHERE number=3");
    expect(db.prepare("SELECT completed_at FROM order_chat WHERE order_number=3").get()).toEqual({ completed_at: 500 });
    expect(db.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 3 });
    expect(db.prepare("SELECT COUNT(*) AS count FROM buyer_order_events").get()).toEqual({ count: 5 });
    expect(db.prepare("SELECT value FROM settings WHERE key='preserve-fixture'").get()).toEqual({ value: "keep" });
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});
