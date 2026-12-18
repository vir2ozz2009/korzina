import { execFileSync } from "node:child_process";
import { stripTypeScriptTypes } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";
import { mtoTableSnapshots } from "./mto-rollback.testing";
import { assertCompatibleMigrations, compareMigrationRevisions } from "./release-migrations";

const oldSha = "55f5a96589f6c90e186979f1e2b09b8fcdd92362";
const candidateSha = "110d2f2769504205dff9adf43c7538755a617e58";
const name = "0060_notify_min.sql";
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" });
const source = (sha: string, path: string) => git("show", `${sha}:${path}`);
const directory = "server/shop/migrations/";
const load = (sha: string) =>
  Object.fromEntries(
    git("ls-tree", "-r", "--name-only", sha, directory)
      .trim()
      .split("\n")
      .filter((path) => path.endsWith(".sql"))
      .map((path) => [path.slice(directory.length), source(sha, path)]),
  );
const previous = load(oldSha),
  files = load(candidateSha);
const context = { kind: "shop" as const, candidateSha };

it("compares the exact Prod/candidate journals and denies all other migration permissions", () => {
  expect(Object.keys(files).filter((path) => !(path in previous))).toEqual([name]);
  expect(() => compareMigrationRevisions(oldSha, candidateSha, process.cwd())).not.toThrow();
  expect(() => assertCompatibleMigrations(previous, files)).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, kind: "platform" })).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, candidateSha: "a".repeat(40) })).toThrow();
  expect(() => assertCompatibleMigrations(previous, { ...previous, "0060_other.sql": files[name] }, context)).toThrow();
  for (const sql of [`${files[name]}\n`, `${files[name]}\nDELETE FROM orders;`])
    expect(() => assertCompatibleMigrations(previous, { ...files, [name]: sql }, context)).toThrow();
  expect(() =>
    assertCompatibleMigrations(previous, { ...files, "0061_bad.sql": "DELETE FROM orders;" }, context),
  ).toThrow();
  const first = Object.keys(previous)[0];
  expect(() => assertCompatibleMigrations({ ...previous, [first]: `${previous[first]}\n` }, files, context)).toThrow();
});

it("preserves old data, excludes old orders/receipts and keeps legacy writes working after rollback", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=ON;");
    for (const sql of Object.values(previous)) db.exec(sql);
    const oldSource = (path: string) => source(oldSha, `server/modules/${path}.ts`);
    const oldSql = (path: string, prefix: string) => {
      const sql = [...oldSource(path).matchAll(/"([^"\n]+)"/g)].map((m) => m[1]).find((s) => s.startsWith(prefix));
      if (!sql) throw new Error(`Missing old SQL: ${prefix}`);
      return sql;
    };
    const create = db.prepare(oldSql("checkout/order", "INSERT INTO orders("));
    const update = db.prepare(
      oldSql("order-changes/write", "UPDATE orders SET status=?,version=?,snapshot=?,fulfillment_state=?"),
    );
    const snapshot = JSON.stringify({
      currency: "RUB",
      totalMinor: 10000,
      lines: [],
      telegramLinked: true,
      time: { date: "2026-12-19" },
    });
    db.exec(
      "INSERT INTO settings VALUES('keep','value'); INSERT INTO sessions VALUES('session','telegram:123','buyer',9999999999999);",
    );
    expect(create.get("telegram:123", 100, "unpaid", null, snapshot, snapshot)).toEqual({ number: 1 });
    db.exec(
      "INSERT INTO workday_notice(id,kind,order_number,created_at,expires_at) VALUES('receipt:1:old','receipt',1,100,9999999999999);",
    );
    const originals = mtoTableSnapshots(db);
    db.exec(files[name]);
    for (const table of originals) {
      if (!table.sql.includes('FROM "settings"')) expect(db.prepare(table.sql).all()).toEqual(table.rows);
    }
    expect(db.prepare("SELECT value FROM settings WHERE key='keep'").get()).toEqual({ value: "value" });
    expect(db.prepare("SELECT key,value FROM settings WHERE key LIKE 'notify_min_%' ORDER BY key").all()).toEqual([
      { key: "notify_min_order_start", value: "1" },
      { key: "notify_min_receipt_cursor", value: "1" },
    ]);
    const storage = {
      sql: {
        exec: (sql: string, ...args: (string | number)[]) => {
          const rows = db.prepare(sql).all(...args);
          return { toArray: () => rows, one: () => rows[0] };
        },
      },
      transactionSync: (fn: () => void) => fn(),
    };
    // Execute enrollment from the immutable candidate, including its threshold
    // check. There is no network/client and no synthetic copy of the guard.
    const runtime = source(candidateSha, "server/modules/seller-orders/notification-waits.ts")
      .replace(/^import .*;\n/gm, "")
      .replaceAll("export ", "");
    const enrollment = runInNewContext(stripTypeScriptTypes(`${runtime}\n({recordOrderWaits,recordReceiptWaits})`), {
      rowFor: (_: unknown, number: number) => db.prepare("SELECT * FROM orders WHERE number=?").get(number),
    });
    enrollment.recordOrderWaits(storage, 1, 100);
    enrollment.recordReceiptWaits(storage);
    expect(db.prepare("SELECT * FROM notification_waits").all()).toEqual([]);
    expect(create.get("telegram:123", 200, "unpaid", null, snapshot, snapshot)).toEqual({ number: 2 });
    enrollment.recordOrderWaits(storage, 2, 200);
    enrollment.recordOrderWaits(storage, 2, 200);
    expect(db.prepare("SELECT kind,order_number FROM notification_waits ORDER BY kind").all()).toEqual([
      { kind: "reminder.accept", order_number: 2 },
      { kind: "reminder.morning", order_number: 2 },
    ]);
    // Exact previous Worker named writes fire the retained new triggers safely.
    update.run("accepted", 2, snapshot, "{}", 2);
    update.run("cancelled", 3, snapshot, "{}", 2);
    expect(db.prepare("SELECT state,due_at FROM notification_waits").all()).toEqual([
      { state: "done", due_at: null },
      { state: "done", due_at: null },
    ]);
    expect(create.get("telegram:123", 300, "unpaid", null, snapshot, snapshot)).toEqual({ number: 3 });
    enrollment.recordOrderWaits(storage, 3, 300);
    db.exec(
      "INSERT INTO settings VALUES('receiving_schedule','{}'); UPDATE settings SET value='null' WHERE key='receiving_schedule';",
    );
    expect(db.prepare("SELECT COUNT(*) AS n FROM orders").get()).toEqual({ n: 3 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM sessions").get()).toEqual({ n: 1 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM workday_notice").get()).toEqual({ n: 1 });
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});
