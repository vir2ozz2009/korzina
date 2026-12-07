import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  notificationRollbackFixture as fixture,
  queuedNotification as notice,
  notificationRollbackNow as now,
} from "./notification-rollback.testing";

it("reproduces D17A-REL01 with the immutable previous dispatcher and 0051 alone", async () => {
  const { db, old } = fixture(false);
  try {
    notice(db, "new:1:seller");
    await old.run(now);
    expect(old.sent.map((body) => body.text)).toEqual(["Заказ №1 отменён"]);
  } finally {
    db.close();
  }
});

it("returns pending new orders to the original sender without a false cancellation or replay on re-upgrade", async () => {
  const { db, old } = fixture();
  try {
    notice(db, "new:1:seller");
    await old.run(now);
    expect(old.sent).toHaveLength(1);
    expect(old.sent[0].text).toMatch(/^Новый заказ №1/);
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='new:1:seller'").get()).toEqual({
      outcome: "unknown",
    });
    await old.run(now + 1000);
    expect(old.sent).toHaveLength(1);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    db.close();
  }
});

it("keeps a real old send with unknown result terminal, including a late repeated producer", async () => {
  const { db, old } = fixture();
  try {
    notice(db, "new:1:seller");
    old.fail(new Error("synthetic lost response"));
    await old.run(now);
    db.exec(
      "INSERT OR IGNORE INTO order_notification_outbox(event_key,kind,order_number,recipient,amount,currency,due_at) VALUES('new:1:seller','new',1,'456',10000,'RUB',1)",
    );
    await old.run(now + 1000);
    expect(old.sent).toHaveLength(1);
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='new:1:seller'").get()).toEqual({
      outcome: "unknown",
    });
  } finally {
    db.close();
  }
});

it("projects a buyer stage for the old renderer, and synchronizes its outcome before a re-upgrade", async () => {
  const { db, old } = fixture();
  try {
    notice(db, "event:1:buyer", "order.accept", "123");
    await old.run(now);
    expect(old.sent).toHaveLength(1);
    await old.run(now + 1000);
    expect(old.sent.map((body) => body.text)).toEqual(["Заказ принят\nЗаказ №1"]);
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='event:1:buyer'").get()).toEqual({
      outcome: "sent",
    });
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='event:1:buyer'").get()).toEqual({
      outcome: "sent",
    });
    await old.run(now + 2000);
    expect(old.sent).toHaveLength(1);
  } finally {
    db.close();
  }
});

it("keeps a compatible projection until a current claim, then suppresses it before API", async () => {
  const { db, old } = fixture();
  try {
    notice(db, "stage", "order.accept", "123");
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='stage'").get()).toEqual({
      outcome: "queued",
    });
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='legacy:stage:123'").get()).toEqual({
      outcome: null,
    });
    db.exec(
      "UPDATE workday_notice_delivery SET outcome='unknown',modern_claim=modern_claim+1 WHERE event='stage' AND outcome='queued'",
    );
    await old.run(now);
    expect(old.sent).toHaveLength(0);
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='legacy:stage:123'").get()).toEqual({
      outcome: "unknown",
    });
  } finally {
    db.close();
  }
});

it("does not intercept current-runtime claims, including an explicit retry of the same operation", () => {
  const { db } = fixture();
  try {
    notice(db, "current");
    for (let attempt = 0; attempt < 2; attempt++) {
      expect(
        db
          .prepare(
            "UPDATE workday_notice_delivery SET outcome='unknown',modern_claim=modern_claim+1,operation='sendMessage' WHERE event='current' AND (outcome IS NULL OR outcome='queued')",
          )
          .run().changes,
      ).toBe(1);
      expect(db.prepare("SELECT COUNT(*) AS n FROM order_notification_outbox").get()).toEqual({ n: 0 });
      if (attempt === 0) db.exec("UPDATE workday_notice_delivery SET outcome=NULL WHERE event='current'");
    }
  } finally {
    db.close();
  }
});

it("preserves every existing table column, terminal claims and named old writes through 0052/0053", async () => {
  const { db, old } = fixture(false);
  try {
    db.exec(
      "INSERT INTO settings VALUES('preserve','keep'); INSERT INTO sessions VALUES('fixture-hash','fixture','guest',9999999999999); INSERT INTO carts(customer,lines) VALUES('fixture','[]'); INSERT INTO media(id,owner,purpose,status,ready,bytes,mime,request_key,fingerprint,created_at) VALUES('photo','seller:fixture','product','attached',1,100,'image/webp','fixture','fixture',1)",
    );
    notice(db, "sent");
    notice(db, "unknown");
    db.exec("UPDATE workday_notice_delivery SET outcome=event");
    const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
    const tables = db
      .prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as { name: string }[];
    const before = tables.map(({ name }) => {
      const columns = (db.prepare(`PRAGMA table_info(${quote(name)})`).all() as { name: string }[]).map((c) =>
        quote(c.name),
      );
      const sql = `SELECT ${columns.join(",")} FROM ${quote(name)} ORDER BY ${columns.join(",")}`;
      return { sql, rows: db.prepare(sql).all() };
    });
    db.exec(readFileSync("server/shop/migrations/0052_notification_rollback.sql", "utf8"));
    db.exec(readFileSync("server/shop/migrations/0053_notification_claim_cursor.sql", "utf8"));
    for (const table of before) expect(db.prepare(table.sql).all()).toEqual(table.rows);
    db.exec(
      "UPDATE orders SET status='accepted',version=version+1 WHERE number=1; UPDATE carts SET revision=revision+1 WHERE customer='fixture'",
    );
    await old.run(now);
    expect(old.sent).toHaveLength(0);
    expect(db.prepare("SELECT id,status FROM media").all()).toEqual([{ id: "photo", status: "attached" }]);
    expect(db.prepare("SELECT token_hash FROM sessions").all()).toEqual([{ token_hash: "fixture-hash" }]);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  } finally {
    db.close();
  }
});
