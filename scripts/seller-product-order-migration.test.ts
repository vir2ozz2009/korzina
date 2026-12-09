import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";

it("СП-14: additive one-time backfill keeps the old catalog and code rollback preserves manual order", () => {
  const db = new DatabaseSync(":memory:");
  try {
    const directory = "server/shop/migrations/";
    const files = readdirSync(directory)
      .filter((name) => name.endsWith(".sql"))
      .sort();
    for (const file of files.filter((name) => name < "0057")) db.exec(readFileSync(directory + file, "utf8"));
    db.exec(
      "INSERT INTO categories(id,name) VALUES('category','Учебная'); INSERT INTO products(id,name,category_id,published) VALUES('b','B','category',1),('a','A','category',1),('c','C','category',0)",
    );
    db.exec(
      "INSERT INTO variants(id,product_id,name,price_minor,stock) VALUES('sku-a','a','шт',100,5),('sku-b','b','шт',200,0)",
    );
    db.exec("INSERT INTO settings VALUES('retained-data','kept')");
    db.exec("INSERT INTO sessions VALUES('fixture-hash','fixture-buyer','guest',9999999999999)");
    const insertOrder = db.prepare(
      "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES(?,1,'new','unpaid','{}')",
    );
    insertOrder.run("before-release");
    const retained = () => ({
      settings: db.prepare("SELECT * FROM settings ORDER BY key").all(),
      sessions: db.prepare("SELECT * FROM sessions ORDER BY token_hash").all(),
      orders: db.prepare("SELECT * FROM orders ORDER BY number").all(),
    });
    const before = retained();
    const snapshot = db
      .prepare("SELECT id,name,category_id,published,visible,available_price FROM products ORDER BY id")
      .all();
    const variants = db.prepare("SELECT * FROM variants ORDER BY id").all();
    const version = db.prepare("SELECT version FROM catalog_state").get() as { version: number };
    db.exec(readFileSync(directory + files.find((name) => name.startsWith("0057")), "utf8"));
    const ordered = () => db.prepare("SELECT id FROM products ORDER BY storefront_position,id").all();
    expect(ordered()).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }]);
    expect(
      db.prepare("SELECT id,name,category_id,published,visible,available_price FROM products ORDER BY id").all(),
    ).toEqual(snapshot);
    expect(db.prepare("SELECT * FROM variants ORDER BY id").all()).toEqual(variants);
    expect(retained()).toEqual(before);
    expect((db.prepare("SELECT version FROM catalog_state").get() as { version: number }).version).toBeGreaterThan(
      version.version,
    );
    db.exec("UPDATE products SET storefront_position=-10 WHERE id='c'");
    insertOrder.run("after-release");
    const after = retained();
    const schema = db.prepare("SELECT name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name").all();
    // Old Worker omits the new column on insert and only updates old columns.
    db.exec("INSERT INTO products(id,name,category_id,published) VALUES('old-created','Новый','category',1)");
    db.exec("UPDATE products SET name='Edited',visible=0 WHERE id='b'");
    expect(retained()).toEqual(after);
    insertOrder.run("after-code-rollback");
    expect(db.prepare("SELECT customer FROM orders ORDER BY number").all()).toEqual([
      { customer: "before-release" },
      { customer: "after-release" },
      { customer: "after-code-rollback" },
    ]);
    expect(ordered()).toEqual([{ id: "old-created" }, { id: "c" }, { id: "a" }, { id: "b" }]);
    // Restart/return to the new Worker does not rerun journalled backfill.
    expect(db.prepare("SELECT name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name").all()).toEqual(schema);
    db.exec("INSERT INTO products(id,name,category_id,published) VALUES('new-created','Новый','category',1)");
    expect(ordered()[0]).toEqual({ id: "new-created" });
    db.exec("DELETE FROM products WHERE id='a'");
    expect(ordered()).toEqual([{ id: "new-created" }, { id: "old-created" }, { id: "c" }, { id: "b" }]);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});
