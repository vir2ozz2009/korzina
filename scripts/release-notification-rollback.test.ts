import { expect, it } from "vitest";
import { adoptLegacyNotifications } from "../server/modules/seller-orders/notification-compatibility";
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
  const { db, storage, old } = fixture();
  try {
    notice(db, "new:1:seller");
    await old.run(now);
    expect(old.sent).toHaveLength(1);
    expect(old.sent[0].text).toMatch(/^Новый заказ №1/);
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='new:1:seller'").get()).toEqual({
      outcome: "unknown",
    });
    adoptLegacyNotifications(storage);
    await old.run(now + 1000);
    expect(old.sent).toHaveLength(1);
    expect(db.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    db.close();
  }
});

it("keeps a real old send with unknown result terminal, including a late repeated producer", async () => {
  const { db, storage, old } = fixture();
  try {
    notice(db, "new:1:seller");
    old.fail(new Error("synthetic lost response"));
    await old.run(now);
    db.exec(
      "INSERT OR IGNORE INTO order_notification_outbox(event_key,kind,order_number,recipient,amount,currency,due_at) VALUES('new:1:seller','new',1,'456',10000,'RUB',1)",
    );
    adoptLegacyNotifications(storage);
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
  const { db, storage, old } = fixture();
  try {
    notice(db, "event:1:buyer", "order.accept", "123");
    await old.run(now);
    expect(old.sent).toHaveLength(0);
    await old.run(now + 1000);
    expect(old.sent.map((body) => body.text)).toEqual(["Заказ принят\nЗаказ №1"]);
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='event:1:buyer'").get()).toEqual({
      outcome: "sent",
    });
    adoptLegacyNotifications(storage);
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='event:1:buyer'").get()).toEqual({
      outcome: "sent",
    });
    await old.run(now + 2000);
    expect(old.sent).toHaveLength(1);
  } finally {
    db.close();
  }
});

it("adopts an unfinished legacy projection without rearming sent/unknown claims", async () => {
  const { db, storage, old } = fixture();
  try {
    notice(db, "stage", "order.accept", "123");
    await old.run(now);
    adoptLegacyNotifications(storage);
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='stage'").get()).toEqual({
      outcome: null,
    });
    expect(db.prepare("SELECT outcome FROM workday_notice_delivery WHERE event='legacy:stage:123'").get()).toEqual({
      outcome: "superseded",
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
            "UPDATE workday_notice_delivery SET outcome='unknown',modern_claim=modern_claim+1,operation='sendMessage' WHERE event='current' AND outcome IS NULL",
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
