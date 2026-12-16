import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";
import { mtoFilesNext, mtoMigration, mtoRollbackFixture, oldMtoSource } from "./mto-rollback.testing";

// Execute the immutable previous Worker's reservation function. Its I/O is only
// local SQLite; no Cloudflare, Telegram or payment client is constructed.
function oldReserve(db: ReturnType<typeof mtoRollbackFixture>) {
  const source = oldMtoSource("order-changes/stock")
    .replace(/^import .*;\n/gm, "")
    .replaceAll("export ", "");
  const reserve = runInNewContext(stripTypeScriptTypes(`${source}\nreserveReplacement`), { ApiError: Error });
  return (quantity: number) =>
    reserve(
      {
        storage: {
          sql: {
            exec: (query: string, ...args: (string | number)[]) => ({ toArray: () => db.prepare(query).all(...args) }),
          },
        },
      },
      { variantId: "variant", quantity },
    );
}

// Retrieve named writes from the exact previous revision rather than retype SQL.
function oldSql(path: string, prefix: string) {
  const sql = [...oldMtoSource(path).matchAll(/"([^"\n]+)"/g)].map((m) => m[1]).find((s) => s.startsWith(prefix));
  if (!sql) throw new Error(`Missing previous Worker SQL: ${prefix}`);
  return sql;
}
const oldStock = oldSql("seller-catalog/bulk", "UPDATE variants SET stock=? WHERE id=?");
const oldOrder = oldSql("order-changes/write", "UPDATE orders SET status=?,version=?,snapshot=?,fulfillment_state=?");
const oldEvent = oldSql("order-changes/write", "INSERT INTO buyer_order_events(");
const oldCreate = oldSql("checkout/order", "INSERT INTO orders(");

it("runs previous Worker stock and order writes after 0059, preserving post-release orders", () => {
  const db = mtoRollbackFixture();
  try {
    db.exec(mtoFilesNext[mtoMigration]);
    // A post-release order remains in the expanded schema during code rollback.
    db.exec(
      "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) SELECT 'new-buyer',200,status,payment_status,snapshot FROM orders WHERE number=1",
    );
    const reserve = oldReserve(db);
    expect(reserve(2)).toBe(true);
    expect(() => reserve(1)).toThrow();
    expect(db.prepare("SELECT stock FROM variants WHERE id='variant'").get()).toEqual({ stock: 0 });
    db.prepare(oldStock).run(3, "variant");
    expect(reserve(1)).toBe(true);
    const snapshot = db.prepare("SELECT snapshot FROM orders WHERE number=2").get()?.snapshot as string;
    db.prepare(oldOrder).run("accepted", 2, snapshot, "{}", 2);
    db.prepare(oldEvent).get(2, "fixture", "order.accept", 300, "{}");
    db.prepare(oldOrder).run("cancelled", 3, snapshot, "{}", 2);
    expect(db.prepare(oldCreate).get("after-rollback", 400, "unpaid", null, snapshot, snapshot)).toEqual({ number: 3 });
    expect(db.prepare("SELECT number,status,snapshot FROM orders ORDER BY number").all()).toEqual([
      { number: 1, status: "placed", snapshot },
      { number: 2, status: "cancelled", snapshot },
      { number: 3, status: "placed", snapshot },
    ]);
    expect(db.prepare("SELECT COUNT(*) AS n FROM product_messages_outbox").get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM buyer_order_events").get()).toEqual({ n: 2 });
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});

it("keeps new restock work durable and idempotent under old stock writes without legacy sends", () => {
  const db = mtoRollbackFixture();
  try {
    db.exec(mtoFilesNext[mtoMigration]);
    db.prepare(oldStock).run(0, "variant");
    db.exec(`INSERT INTO restock_asks(variant_id,customer,wave,selected) VALUES
      ('variant','telegram:fixture',0,1),('variant','guest:fixture',0,1)`);
    expect(db.prepare("SELECT waiting_count FROM variants").get()).toEqual({ waiting_count: 2 });
    db.prepare(oldStock).run(2, "variant");
    db.prepare(oldStock).run(3, "variant");
    expect(db.prepare("SELECT id,recipient,kind,attempts,outcome FROM product_messages_outbox").all()).toEqual([
      { id: "restock:variant:0", recipient: "telegram:fixture", kind: "restock", attempts: 0, outcome: null },
    ]);
    expect(db.prepare("SELECT * FROM restock_asks").all()).toEqual([]);
    expect(db.prepare("SELECT wave FROM restock_waves").get()).toEqual({ wave: 1 });
    expect(db.prepare("SELECT waiting_count FROM products").get()).toEqual({ waiting_count: 0 });
    for (const table of ["order_notification_outbox", "workday_notice_delivery"])
      expect(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()).toEqual({ n: 0 });
    // The previous runtime has no product-message dispatcher. Pending work is
    // retained for re-upgrade; it cannot be mistaken for an old order notice.
    for (const path of ["seller-orders/notifications", "seller-orders/workday-notifications"])
      expect(oldMtoSource(path)).not.toContain("product_messages_outbox");
    db.exec("INSERT INTO restock_asks(variant_id,customer,wave,selected) VALUES('variant','guest:fixture',1,1)");
    db.exec("DELETE FROM sessions WHERE token_hash='fixture-hash'");
    expect(db.prepare("SELECT * FROM restock_asks").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});

it("handles legacy cancellation of MTO orders, active-application uniqueness and cart markers", () => {
  const db = mtoRollbackFixture();
  try {
    db.exec(mtoFilesNext[mtoMigration]);
    db.exec(`INSERT INTO applications(id,customer,product_id,name,initial_text,currency,last_at,open,current_order)
      VALUES('old','guest:fixture','product','Fixture','request','RUB',100,0,1),
            ('new','guest:fixture','product','Fixture','request','RUB',200,1,NULL);
      INSERT INTO application_offers VALUES('offer','old',10000,'Fixture',100,1);
      UPDATE applications SET offer_id='offer' WHERE id='old';`);
    const snapshot = db.prepare("SELECT snapshot FROM orders WHERE number=1").get()?.snapshot as string;
    db.prepare(oldOrder).run("cancelled", 2, snapshot, "{}", 1);
    db.prepare(oldOrder).run("cancelled", 3, snapshot, "{}", 1);
    expect(db.prepare("SELECT id,open,offer_id FROM applications ORDER BY id").all()).toEqual([
      { id: "new", open: 1, offer_id: null },
      { id: "old", open: 0, offer_id: null },
    ]);
    expect(
      db.prepare("SELECT kind,json_extract(details,'$.nextApplication') AS next FROM application_events").all(),
    ).toEqual([{ kind: "cancelled", next: "new" }]);
    db.exec("UPDATE carts SET lines='[\"offer:offer\"]' WHERE customer='guest:fixture'");
    expect(db.prepare("SELECT value FROM settings WHERE key='application-cart:guest:fixture'").get()).toEqual({
      value: "1",
    });
    db.exec("UPDATE carts SET lines='[]',revision=revision+1 WHERE customer='guest:fixture'");
    expect(db.prepare("SELECT value FROM settings WHERE key='application-cart:guest:fixture'").get()).toBeUndefined();
    expect(db.prepare("SELECT * FROM application_offers").all()).toHaveLength(1);
    expect(db.prepare("SELECT COUNT(*) AS n FROM product_messages_outbox").get()).toEqual({ n: 0 });
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});
