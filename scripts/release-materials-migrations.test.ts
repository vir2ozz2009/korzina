import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { assertCompatibleMigrations, compareMigrationRevisions } from "./release-migrations";

const directory = new URL("../server/shop/migrations/", import.meta.url);
const files = Object.fromEntries(
  readdirSync(directory)
    .filter((name) => name.endsWith(".sql") && name < "0050")
    .sort()
    .map((name) => [name, readFileSync(new URL(name, directory), "utf8")]),
);
const previous = Object.fromEntries(Object.entries(files).filter(([name]) => name < "0046"));
const context = { kind: "shop" as const, candidateSha: "29aded01a5092d08698029d93593605f59344729" };
const guard = "0049_material_photo_retention.sql";
const oldSha = "fd12b014e0460e16b1ec3e6b25bd618198135438";
const oldPhotos = execFileSync("git", ["show", `${oldSha}:server/modules/seller-catalog/photos.ts`], {
  encoding: "utf8",
});
const retireSql = /`(UPDATE media SET expires_at=[\s\S]*?)`/.exec(oldPhotos)?.[1];
if (!retireSql) throw new Error("Нет штатного запроса старого кода");

it("keeps the original unsafe candidate blocked and permits only the reviewed files with photo retention", () => {
  expect(() => compareMigrationRevisions(oldSha, context.candidateSha, process.cwd())).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, context)).not.toThrow();
  expect(() => assertCompatibleMigrations(previous, files)).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, kind: "platform" })).toThrow();
  const withoutGuard = { ...files };
  delete withoutGuard[guard];
  expect(() => assertCompatibleMigrations(previous, withoutGuard, context)).toThrow();
  for (const name of ["0046_materials.sql", guard]) {
    expect(() => assertCompatibleMigrations(previous, { ...files, [name]: `${files[name]}\n` }, context)).toThrow();
    const renamed = { ...files };
    delete renamed[name];
    renamed[name.replace("material", "other")] = files[name];
    expect(() => assertCompatibleMigrations(previous, renamed, context)).toThrow();
  }
  expect(() =>
    assertCompatibleMigrations(previous, { ...files, "0050_bad.sql": "DELETE FROM orders;" }, context),
  ).toThrow();
  expect(() =>
    assertCompatibleMigrations(
      previous,
      { ...files, "0050_bad.sql": "CREATE TRIGGER arbitrary AFTER INSERT ON media BEGIN DELETE FROM orders; END;" },
      context,
    ),
  ).toThrow();
});

it("preserves old data and writes, retaining material photos through old product removal and media cleanup", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=ON;");
    for (const sql of Object.values(previous)) db.exec(sql);
    db.exec(`
      INSERT INTO settings VALUES('shop_id','fixture-shop');
      INSERT INTO settings VALUES('preserve-fixture','keep');
      INSERT INTO sessions VALUES('fixture-hash','fixture-customer','guest',9999999999999);
      INSERT INTO carts(customer,lines) VALUES('fixture-customer','[]');
      INSERT INTO media(id,owner,purpose,status,ready,bytes,mime,request_key,fingerprint,created_at)
        VALUES('photo','seller:fixture','product','attached',1,100,'image/webp','fixture','fixture',1);
      INSERT INTO categories(id,name) VALUES('category','Fixture');
      INSERT INTO products(id,name,category_id) VALUES('product','Fixture','category');
      INSERT INTO product_photos VALUES('product',0,'photo');
    `);
    const order = db.prepare(
      "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES(?,1,'new','unpaid',?)",
    );
    const snapshot = JSON.stringify({ currency: "RUB", totalMinor: 10000, lines: [], customerName: "Fixture" });
    order.run("before-release", snapshot);
    const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
    const tables = db
      .prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as { name: string }[];
    const original = tables.map(({ name }) => {
      const columns = (db.prepare(`PRAGMA table_info(${quote(name)})`).all() as { name: string }[]).map((c) => c.name);
      const sql = `SELECT ${columns.map(quote).join(",")} FROM ${quote(name)} ORDER BY ${columns.map(quote).join(",")}`;
      return { sql, rows: db.prepare(sql).all() };
    });
    for (const [name, sql] of Object.entries(files)) if (!(name in previous)) db.exec(sql);
    for (const table of original) expect(db.prepare(table.sql).all()).toEqual(table.rows);

    db.exec(`
      INSERT INTO materials(id,kind,data,photo_id,position) VALUES('collection','collections','{}','photo',0);
      INSERT INTO collection_products VALUES('collection','product',0);
      DELETE FROM products WHERE id='product';
    `);
    // Use the immutable previous Worker's SQL, not a rewritten approximation.
    db.prepare(retireSql).run(12345, JSON.stringify(["photo"]), "product");
    const cleanupSql = `SELECT media.id FROM media JOIN settings ON settings.key='shop_id'
      WHERE media.expires_at<=? ORDER BY media.expires_at LIMIT ?`;
    expect(db.prepare(cleanupSql).all(12345, 50)).toEqual([]);
    expect(db.prepare("SELECT status,expires_at FROM media WHERE id='photo'").get()).toEqual({
      status: "attached",
      expires_at: null,
    });
    expect(db.prepare("SELECT version FROM materials WHERE id='collection'").get()).toEqual({ version: 1 });
    expect(db.prepare("SELECT * FROM collection_products").all()).toEqual([]);
    // The old media-delete action also schedules expiry; retained references must win.
    db.exec("UPDATE media SET status='deleted',expires_at=12345 WHERE id='photo'");
    expect(db.prepare(cleanupSql).all(12345, 50)).toEqual([]);
    order.run("after-code-rollback", snapshot);
    db.exec("UPDATE orders SET status='accepted' WHERE customer='after-code-rollback'");
    db.exec("UPDATE carts SET revision=revision+1 WHERE customer='fixture-customer'");
    expect(db.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 2 });
    expect(db.prepare("SELECT photo_id FROM materials WHERE id='collection'").get()).toEqual({ photo_id: "photo" });
    expect(db.prepare("SELECT value FROM settings WHERE key='preserve-fixture'").get()).toEqual({ value: "keep" });
    expect(db.prepare("SELECT token_hash FROM sessions").all()).toEqual([{ token_hash: "fixture-hash" }]);
    // The protection stops when the final material reference is removed.
    db.exec("DELETE FROM materials WHERE id='collection'");
    db.prepare(retireSql).run(12345, JSON.stringify(["photo"]), "product");
    expect(db.prepare(cleanupSql).all(12345, 50)).toEqual([{ id: "photo" }]);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});
