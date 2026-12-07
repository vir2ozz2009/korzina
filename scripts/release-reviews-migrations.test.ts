import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { assertCompatibleMigrations, compareMigrationRevisions } from "./release-migrations";

const oldSha = "a1318dc893a86edc206498015d28acd0f703f3f3";
const candidateSha = "a27e25f5039ceea95ad6894a37fbf9250c22194c";
const directory = "server/shop/migrations/";
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" });
const files = Object.fromEntries(
  git("ls-tree", "-r", "--name-only", candidateSha, directory)
    .trim()
    .split("\n")
    .filter((path) => path.endsWith(".sql"))
    .map((path) => [path.slice(directory.length), git("show", `${candidateSha}:${path}`)]),
);
const name = "0050_reviews.sql";
const previous = Object.fromEntries(Object.entries(files).filter(([path]) => path !== name));
const context = { kind: "shop" as const, candidateSha };

it("permits only the accepted reviews migration bytes, filename, namespace and SHA", () => {
  expect(() => compareMigrationRevisions(oldSha, candidateSha, process.cwd())).not.toThrow();
  expect(() => assertCompatibleMigrations(previous, files)).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, kind: "platform" })).toThrow();
  expect(() => assertCompatibleMigrations(previous, files, { ...context, candidateSha: "a".repeat(40) })).toThrow();
  expect(() => assertCompatibleMigrations(previous, { ...files, [name]: `${files[name]}\n` }, context)).toThrow();
  expect(() => assertCompatibleMigrations(previous, { ...previous, "0050_other.sql": files[name] }, context)).toThrow();
  expect(() =>
    assertCompatibleMigrations(previous, { ...files, "0051_bad.sql": "DELETE FROM orders;" }, context),
  ).toThrow();
  expect(() =>
    assertCompatibleMigrations(
      previous,
      {
        ...files,
        "0051_bad.sql": "CREATE TRIGGER arbitrary AFTER INSERT ON product_reviews BEGIN DELETE FROM orders; END;",
      },
      context,
    ),
  ).toThrow();
});

it("preserves old rows and settings, and retains reviews through old named writes after code rollback", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=ON;");
    for (const sql of Object.values(previous)) db.exec(sql);
    const insertOrder = db.prepare(
      "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES(?,1,'new','unpaid',?)",
    );
    const snapshot = JSON.stringify({ currency: "RUB", totalMinor: 10000, lines: [], customerName: "Fixture" });
    insertOrder.run("before-release", snapshot);
    db.exec(`
      INSERT INTO settings VALUES('preserve-fixture','keep');
      INSERT INTO sessions VALUES('fixture-hash','fixture-buyer','guest',9999999999999);
      INSERT INTO carts(customer,lines) VALUES('fixture-buyer','[]');
      INSERT INTO categories(id,name) VALUES('category','Fixture');
      INSERT INTO products(id,name,category_id) VALUES('product','Fixture','category');
      INSERT INTO variants(id,product_id,name,price_minor) VALUES('variant','product','500 g',10000);
      INSERT INTO media(id,owner,purpose,status,ready,bytes,mime,request_key,fingerprint,created_at)
        VALUES('photo','seller:fixture','product','attached',1,100,'image/webp','fixture','fixture',1);
      INSERT INTO materials(id,kind,data,photo_id,position) VALUES('collection','collections','{}','photo',0);
    `);
    const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
    const tables = db
      .prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as { name: string }[];
    const original = tables.map(({ name }) => {
      const columns = (db.prepare(`PRAGMA table_info(${quote(name)})`).all() as { name: string }[]).map((c) => c.name);
      const sql = `SELECT ${columns.map(quote).join(",")} FROM ${quote(name)} ORDER BY ${columns.map(quote).join(",")}`;
      return { sql, rows: db.prepare(sql).all() };
    });
    db.exec(files[name]);
    for (const table of original) expect(db.prepare(table.sql).all()).toEqual(table.rows);
    expect(db.prepare("SELECT enabled,comments FROM review_state").get()).toEqual({ enabled: 0, comments: 1 });
    expect(db.prepare("SELECT reviews_enabled FROM catalog_state").get()).toEqual({ reviews_enabled: 0 });
    db.exec(`
      INSERT INTO product_reviews(id,customer,product_id,name,name_key,pack,order_number,line,stars,comment,created_at,buyer_updated_at)
        VALUES('review','fixture-buyer','product','Fixture','fixture','500 g',1,'variant',4,'Keep',1,1);
      UPDATE review_state SET enabled=1;
    `);
    const reviews = db.prepare("SELECT * FROM product_reviews").all();
    // Code rollback retains the schema. Old order/cart/catalog writes omit new fields.
    insertOrder.run("after-code-rollback", snapshot);
    db.exec(`
      UPDATE orders SET status='accepted',version=version+1 WHERE customer='after-code-rollback';
      UPDATE carts SET revision=revision+1 WHERE customer='fixture-buyer';
      UPDATE variants SET price_minor=11000 WHERE id='variant';
      INSERT INTO variants(id,product_id,name,price_minor) VALUES('new-variant','product','1 kg',20000);
      UPDATE catalog_state SET currency='VND' WHERE id=1;
    `);
    expect(db.prepare("SELECT * FROM product_reviews").all()).toEqual(reviews);
    expect(db.prepare("SELECT rating_count,rating_sum FROM variants ORDER BY id").all()).toEqual([
      { rating_count: 1, rating_sum: 4 },
      { rating_count: 1, rating_sum: 4 },
    ]);
    expect(db.prepare("SELECT reviews_enabled FROM catalog_state").get()).toEqual({ reviews_enabled: 1 });
    expect(db.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 2 });
    expect(db.prepare("SELECT value FROM settings WHERE key='preserve-fixture'").get()).toEqual({ value: "keep" });
    expect(db.prepare("SELECT photo_id FROM materials WHERE id='collection'").get()).toEqual({ photo_id: "photo" });
    expect(db.prepare("SELECT token_hash FROM sessions").all()).toEqual([{ token_hash: "fixture-hash" }]);
    db.exec("UPDATE product_reviews SET stars=5; DELETE FROM product_reviews;");
    expect(db.prepare("SELECT rating_count,rating_sum FROM variants ORDER BY id").all()).toEqual([
      { rating_count: 0, rating_sum: 0 },
      { rating_count: 0, rating_sum: 0 },
    ]);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});
