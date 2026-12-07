import { expect, it } from "vitest";
import { adoptLegacyNotifications } from "../server/modules/seller-orders/notification-compatibility";
import {
  notificationRollbackFixture as fixture,
  queuedNotification as notice,
  notificationRollbackNow as now,
} from "./notification-rollback.testing";

it("delivers a new order created by the immutable old producer after rollback exactly once", async () => {
  const { db, old, storage } = fixture();
  try {
    db.prepare(
      "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) SELECT 'guest',?,'placed','unpaid',snapshot FROM orders WHERE number=1",
    ).run(now);
    db.prepare("INSERT INTO order_outbox(order_number,event,created_at) VALUES(2,'placed',?)").run(now);
    await old.run(now);
    expect(old.sent.map((body) => body.text)).toHaveLength(1);
    expect(old.sent[0].text).toMatch(/^Новый заказ №2/);
    adoptLegacyNotifications(storage);
    await old.run(now + 1000);
    expect(old.sent).toHaveLength(1);
  } finally {
    db.close();
  }
});

it("permits the immutable old sender's explicit known-failure retry without duplicating its queue", async () => {
  const { db, old, storage } = fixture();
  try {
    notice(db, "new:1:seller");
    old.retry();
    await old.run(now);
    expect(old.sent).toHaveLength(1);
    expect(db.prepare("SELECT attempts FROM order_notification_outbox").all()).toEqual([{ attempts: 1 }]);
    old.recover();
    await old.run(now + 20000);
    expect(old.sent).toHaveLength(2);
    expect(db.prepare("SELECT COUNT(*) AS n FROM order_notification_outbox").get()).toEqual({ n: 0 });
    adoptLegacyNotifications(storage);
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='new:1:seller'").get()).toEqual({
      outcome: "unknown",
    });
  } finally {
    db.close();
  }
});

it("uses the existing buyer event for an old payment producer without creating another delivery", async () => {
  const { db, old, storage } = fixture();
  try {
    db.prepare(
      "INSERT INTO buyer_order_events(order_number,actor,event,created_at,details) VALUES(1,'owner','order.recordPayment',?, '{}')",
    ).run(now);
    const event = db.prepare("SELECT id FROM buyer_order_events").get() as { id: number };
    db.prepare(
      "INSERT INTO order_notification_outbox(event_key,kind,order_number,recipient,amount,currency,due_at) VALUES(?,'debt',1,'123',500,'RUB',?)",
    ).run(`payment:${event.id}`, now);
    await old.run(now);
    expect(old.sent.map((body) => body.text)).toEqual(["Доплатите 500 RUB по заказу №1"]);
    adoptLegacyNotifications(storage);
    await old.run(now + 1000);
    expect(old.sent).toHaveLength(1);
  } finally {
    db.close();
  }
});

it("keeps current-runtime financial producers on one queue and preserves their terminal outcomes", () => {
  const { db, storage } = fixture();
  try {
    db.exec(
      "INSERT INTO order_notification_outbox(event_key,kind,order_number,recipient,amount,currency,due_at,runtime) VALUES('payment:7','paid',1,'123',500,'RUB',1,17)",
    );
    expect(db.prepare("SELECT COUNT(*) AS n FROM order_notification_outbox").get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT event,recipient,outcome FROM workday_notice_delivery").all()).toEqual([
      { event: "payment:7", recipient: "123", outcome: null },
    ]);
    db.exec(
      "UPDATE workday_notice_delivery SET outcome='sent'; INSERT INTO order_notification_outbox(event_key,kind,order_number,recipient,amount,currency,due_at,runtime) VALUES('payment:7','paid',1,'123',500,'RUB',1,17)",
    );
    adoptLegacyNotifications(storage);
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery").get()).toEqual({ outcome: "sent" });
  } finally {
    db.close();
  }
});

it("renders pending stock with the product name through the old Worker and retains shop data", async () => {
  const { db, old, storage } = fixture();
  try {
    db.exec(
      "INSERT INTO settings VALUES('preserve','keep'); INSERT INTO sessions VALUES('fixture-hash','fixture','guest',9999999999999); INSERT INTO categories(id,name) VALUES('cat','Fixture'); INSERT INTO products(id,name,category_id,published,visible) VALUES('product','Fixture product','cat',1,1); INSERT INTO variants(id,product_id,name,price_minor,stock) VALUES('variant','product','500 g',100,6);",
    );
    db.exec("UPDATE variants SET stock=0 WHERE id='variant'");
    await old.run(now + 1000);
    await old.run(now + 2000);
    expect(old.sent.map((body) => body.text)).toEqual(["Закончился: Fixture product\n500 g"]);
    adoptLegacyNotifications(storage);
    expect(db.prepare("SELECT value FROM settings WHERE key='preserve'").get()).toEqual({ value: "keep" });
    expect(db.prepare("SELECT token_hash FROM sessions").all()).toEqual([{ token_hash: "fixture-hash" }]);
    expect(db.prepare("SELECT COUNT(*) AS n FROM orders").get()).toEqual({ n: 1 });
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});

it("retains the regular reminder identity required by the original sender", async () => {
  const { db, old, storage } = fixture();
  try {
    notice(db, "regular:1:1", "regular", "123");
    await old.run(now);
    expect(old.sent.map((body) => body.text)).toEqual(["Регулярный заказ"]);
    adoptLegacyNotifications(storage);
    await old.run(now + 1000);
    expect(old.sent).toHaveLength(1);
  } finally {
    db.close();
  }
});

it("never renders a new-only event through the old cancellation fallback", async () => {
  const { db, old } = fixture();
  try {
    notice(db, "promo:fixture", "promo", "123");
    await old.run(now);
    expect(old.sent).toHaveLength(0);
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='promo:fixture'").get()).toEqual({
      outcome: "revoked",
    });
    expect(db.prepare("SELECT customer FROM orders WHERE number=1").get()).toEqual({ customer: "telegram:123" });
  } finally {
    db.close();
  }
});

it("uses indexes for the empty compatibility checks rather than scanning retained notification history", () => {
  const { db, storage } = fixture();
  try {
    const queries: string[] = [];
    const wrapped = {
      ...storage,
      sql: {
        exec(query: string, ...args: (string | number | null)[]) {
          queries.push(query);
          return storage.sql.exec(query, ...args);
        },
      },
    } as unknown as DurableObjectStorage;
    adoptLegacyNotifications(wrapped);
    for (const query of queries) {
      const plan = db.prepare(`EXPLAIN QUERY PLAN ${query}`).all() as { detail: string }[];
      expect(plan.some((row) => /SCAN (e|order_notification_outbox)(?:$|\s+(?!USING))/.test(row.detail))).toBe(false);
    }
  } finally {
    db.close();
  }
});
