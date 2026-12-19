import { execFileSync } from "node:child_process";
import type { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { mtoFiles, mtoPrevious, mtoRollbackFixture, mtoTableSnapshots } from "./mto-rollback.testing";
import { assertCompatibleMigrations, compareMigrationRevisions } from "./release-migrations";

const oldSha = "a0bb146e0753e30de0cd485cd220dcc86611ab73";
const candidateSha = "abc431d6ef719460cddd3742c4166ad57be8770b";
const names = ["0061_seller_tables.sql", "0062_tables_export_budget.sql"];
const previous = mtoFiles(oldSha),
  files = mtoFiles(candidateSha);
const context = { kind: "shop" as const, candidateSha };

it("allows only the accepted Prod/candidate migration bytes and preserves all other guards", () => {
  expect(Object.keys(files).filter((name) => !(name in previous))).toEqual(names);
  expect(() => compareMigrationRevisions(oldSha, candidateSha, process.cwd())).not.toThrow();
  expect(() => assertCompatibleMigrations(previous, files)).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, kind: "platform" })).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, candidateSha: "a".repeat(40) })).toThrow();
  for (const name of names) {
    for (const sql of [`${files[name]}\n`, `${files[name]}\nDELETE FROM orders;`])
      expect(() => assertCompatibleMigrations(previous, { ...files, [name]: sql }, context)).toThrow();
  }
  expect(() =>
    assertCompatibleMigrations(previous, { ...previous, "0061_other.sql": files[names[0]] }, context),
  ).toThrow();
  expect(() =>
    assertCompatibleMigrations(previous, { ...files, "0063_bad.sql": "DROP TABLE orders;" }, context),
  ).toThrow();
  const first = Object.keys(previous)[0];
  expect(() => assertCompatibleMigrations({ ...previous, [first]: `${previous[first]}\n` }, files, context)).toThrow();
});

it("preserves every legacy row and runs exact previous Worker writes after upgrade and code rollback", () => {
  const db = mtoRollbackFixture();
  const control = mtoRollbackFixture();
  const oldSql = (target: DatabaseSync, path: string, prefix: string) => {
    const source = execFileSync("git", ["show", `${oldSha}:server/modules/${path}.ts`], { encoding: "utf8" });
    const sql = [...source.matchAll(/"([^"\n]+)"/g)].map((m) => m[1]).find((s) => s.startsWith(prefix));
    if (!sql) throw new Error(`Missing old SQL: ${prefix}`);
    return target.prepare(sql);
  };
  try {
    for (const [name, sql] of Object.entries(previous)) {
      if (name in mtoPrevious) continue;
      db.exec(sql);
      control.exec(sql);
    }
    // The two fixtures independently generated the customer's opaque reference.
    control
      .prepare("UPDATE buyer_order_revisions SET customer_ref=? WHERE customer=?")
      .run(
        db.prepare("SELECT customer_ref FROM buyer_order_revisions WHERE customer='guest:fixture'").get()
          ?.customer_ref as string,
        "guest:fixture",
      );
    const originals = mtoTableSnapshots(db);
    for (const name of names) db.exec(files[name]);
    for (const table of originals) expect(db.prepare(table.sql).all()).toEqual(table.rows);
    const snapshot = db.prepare("SELECT snapshot FROM orders WHERE number=1").get()?.snapshot as string;
    // Keep post-release order and import history through a code-only rollback.
    db.exec("INSERT INTO table_import_history VALUES('history','seller:fixture',200,0,1)");
    for (const target of [db, control]) {
      const create = oldSql(target, "checkout/order", "INSERT INTO orders(");
      const update = oldSql(
        target,
        "order-changes/write",
        "UPDATE orders SET status=?,version=?,snapshot=?,fulfillment_state=?",
      );
      const stock = oldSql(target, "seller-catalog/bulk", "UPDATE variants SET stock=? WHERE id=?");
      expect(create.get("guest:fixture", 200, "unpaid", null, snapshot, snapshot)).toEqual({ number: 2 });
      update.run("accepted", 2, snapshot, "{}", 2);
      stock.run(4, "variant");
      update.run("cancelled", 3, snapshot, "{}", 2);
      expect(create.get("guest:fixture", 300, "unpaid", null, snapshot, snapshot)).toEqual({ number: 3 });
    }
    expect(db.prepare("SELECT number,status FROM orders ORDER BY number").all()).toEqual([
      { number: 1, status: "placed" },
      { number: 2, status: "cancelled" },
      { number: 3, status: "placed" },
    ]);
    expect(db.prepare("SELECT stock FROM variants WHERE id='variant'").get()).toEqual({ stock: 4 });
    expect(db.prepare("SELECT id FROM table_import_history").all()).toEqual([{ id: "history" }]);
    // New FK cascades delete only their own temporary import records.
    db.exec(`INSERT INTO table_bases(id,created_at,expires_at,currency) VALUES('base',1,2,'RUB');
      INSERT INTO table_base_rows VALUES('base','row','product','{}');
      INSERT INTO table_previews(id,base,actor,fingerprint,expires_at,warnings,issues,version)
        VALUES('preview','base','seller:fixture','fingerprint',2,'[]','[]','1');
      INSERT INTO table_preview_rows(preview,row,data) VALUES('preview',1,'{}');
      DELETE FROM table_bases WHERE id='base';`);
    for (const table of ["table_base_rows", "table_previews", "table_preview_rows"])
      expect(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()).toEqual({ n: 0 });
    for (const table of mtoTableSnapshots(control)) expect(db.prepare(table.sql).all()).toEqual(table.rows);
    expect(db.prepare("SELECT value FROM settings WHERE key='preserve-fixture'").get()).toEqual({ value: "keep" });
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
    control.close();
  }
});
