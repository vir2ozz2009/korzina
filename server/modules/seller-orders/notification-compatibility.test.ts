import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { recoveredSnapshot } from "../../backup/recovery-snapshot";
import { snapshotShop } from "../../backup/snapshot";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import {
  buyerNotice,
  notificationFixture,
  notificationSecrets,
  notificationShop,
  telegramBuyer,
  telegramMock,
} from "./notification.testing";

import { ensureLegacyNotification } from "./notification-compatibility";
import { sendWorkdayNotifications } from "./workday-notifications";

beforeAll(setupPlatform);
afterEach(() => vi.unstubAllGlobals());
it("old claim cannot match the hidden canonical row on the actual Workers SQLite cursor", async () => {
  const { number } = await notificationFixture();
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const now = Date.now();
    storage.sql.exec(
      "INSERT INTO workday_notice(id,kind,order_number,created_at,expires_at,expanded) VALUES('old-claim','new',?,?,?,1)",
      number,
      now,
      now + 86400000,
    );
    storage.sql.exec(
      "INSERT INTO workday_notice_delivery(event,recipient,due_at) VALUES('old-claim','990000033',?)",
      now,
    );
    ensureLegacyNotification(storage, "old-claim", "990000033", now);
    const claim = storage.sql.exec(
      "UPDATE workday_notice_delivery SET outcome=? WHERE event=? AND recipient=? AND outcome IS NULL",
      "unknown",
      "old-claim",
      "990000033",
    );
    expect(claim.rowsWritten).toBe(0);
    expect(storage.sql.exec("SELECT kind FROM order_notification_outbox").toArray()).toEqual([{ kind: "new" }]);
  });
});

it("old SELECT reads only the compatible stage and its claim preserves unknown on the original", async () => {
  const { number } = await notificationFixture();
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const now = Date.now();
    storage.sql.exec(
      "INSERT INTO workday_notice(id,kind,order_number,recipient,created_at,expires_at,expanded) VALUES('stage','order.accept',?,'990000033',?,?,1)",
      number,
      now,
      now + 86400000,
    );
    storage.sql.exec("INSERT INTO workday_notice_delivery(event,recipient,due_at) VALUES('stage','990000033',?)", now);
    const rows = storage.sql
      .exec<{ id: string; kind: string }>(
        `SELECT e.*,d.recipient AS chat,d.attempts FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event WHERE d.outcome IS NULL AND d.due_at<=? AND e.expires_at>? ORDER BY d.due_at LIMIT 10`,
        now,
        now,
      )
      .toArray();
    expect(rows.map((r) => ({ id: r.id, kind: r.kind }))).toEqual([{ id: "legacy:stage:990000033", kind: "accepted" }]);
    expect(
      storage.sql.exec(
        "UPDATE workday_notice_delivery SET outcome='unknown' WHERE event=? AND recipient=? AND outcome IS NULL",
        rows[0].id,
        "990000033",
      ).rowsWritten,
    ).toBeGreaterThan(0);
    expect(storage.sql.exec("SELECT outcome FROM workday_notice_delivery WHERE event='stage'").one()).toEqual({
      outcome: "unknown",
    });
    expect(
      storage.sql.exec(
        "UPDATE workday_notice_delivery SET outcome='unknown',modern_claim=modern_claim+1 WHERE event='stage' AND (outcome IS NULL OR outcome='queued')",
      ).rowsWritten,
    ).toBe(0);
  });
});

it("current sender ignores the old projection and claims both representations before one API call", async () => {
  const { number } = await notificationFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const now = Date.now();
    storage.sql.exec("UPDATE orders SET status='accepted' WHERE number=?", number);
    buyerNotice(storage, number, "current-stage", "order.accept", now);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    expect(mock.requests.map((r) => r.method)).toEqual(["sendMessage"]);
    expect(
      storage.sql
        .exec(
          "SELECT DISTINCT d.outcome FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event WHERE e.id='current-stage' OR e.legacy_event='current-stage'",
        )
        .toArray(),
    ).toEqual([{ outcome: "sent" }]);
    expect(
      storage.sql
        .exec(
          "SELECT 1 FROM workday_notice_delivery WHERE event='current-stage' AND recipient=? AND outcome IS NULL",
          telegramBuyer,
        )
        .toArray(),
    ).toEqual([]);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now + 1000);
    expect(mock.requests).toHaveLength(1);
  });
});

it("a known financial retry recreates the old projection and unknown never re-arms it", async () => {
  const { number } = await notificationFixture(),
    mock = telegramMock();
  mock.fetch.mockImplementationOnce(async () =>
    Response.json({ ok: false, parameters: { retry_after: 120 } }, { status: 429 }),
  );
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const now = Date.now();
    storage.sql.exec("UPDATE orders SET payment_status='confirmed' WHERE number=?", number);
    buyerNotice(storage, number, "financial-retry", "paid", now);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    expect(mock.fetch).toHaveBeenCalledTimes(1);
    expect(storage.sql.exec("SELECT outcome FROM workday_notice_delivery WHERE event='financial-retry'").one()).toEqual(
      { outcome: "queued" },
    );
    const projection = storage.sql
      .exec<{ event_key: string }>(
        "SELECT event_key FROM order_notification_outbox WHERE legacy_event='financial-retry'",
      )
      .one();
    // This is the immutable old sender's pre-send claim, on the real Workers cursor.
    expect(
      storage.sql.exec("DELETE FROM order_notification_outbox WHERE event_key=?", projection.event_key).rowsWritten,
    ).toBeGreaterThan(0);
    expect(storage.sql.exec("SELECT outcome FROM workday_notice_delivery WHERE event='financial-retry'").one()).toEqual(
      { outcome: "unknown" },
    );
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now + 120000);
    expect(mock.fetch).toHaveBeenCalledTimes(1);
  });
});

it("recovery suppresses the new waiting marker and preserves unknown without changing live state", async () => {
  const { number } = await notificationFixture();
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const now = Date.now();
    for (const id of ["recover-pending", "recover-unknown"]) {
      buyerNotice(storage, number, id, "paid", now);
      storage.sql.exec(
        "INSERT INTO workday_notice_delivery(event,recipient,due_at) VALUES(?,?,?)",
        id,
        telegramBuyer,
        now,
      );
      ensureLegacyNotification(storage, id, telegramBuyer, now);
    }
    storage.sql.exec("UPDATE workday_notice_delivery SET outcome='unknown' WHERE event='recover-unknown'");
    const source = snapshotShop(storage),
      copy = recoveredSnapshot(source);
    const deliveries = copy.tables.find((t) => t.name === "workday_notice_delivery");
    if (!deliveries) throw new Error("Missing delivery snapshot");
    const outcomes = Object.fromEntries(
      deliveries.rows.map((row) => [
        row[deliveries.columns.indexOf("event")],
        row[deliveries.columns.indexOf("outcome")],
      ]),
    );
    expect(outcomes).toMatchObject({ "recover-pending": "revoked", "recover-unknown": "unknown" });
    expect(copy.tables.find((t) => t.name === "order_notification_outbox")?.rows).toEqual([]);
    expect(storage.sql.exec("SELECT outcome FROM workday_notice_delivery WHERE event='recover-pending'").one()).toEqual(
      { outcome: "queued" },
    );
  });
});

it("the old sender's explicit retry keeps the original identity when legacy_event is omitted", async () => {
  const { number } = await notificationFixture();
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const now = Date.now();
    buyerNotice(storage, number, "retry-identity", "paid", now);
    storage.sql.exec(
      "INSERT INTO workday_notice_delivery(event,recipient,due_at) VALUES('retry-identity',?,?)",
      telegramBuyer,
      now,
    );
    ensureLegacyNotification(storage, "retry-identity", telegramBuyer, now);
    const row = storage.sql
      .exec<{
        event_key: string;
        kind: string;
        order_number: number;
        recipient: string;
        amount: number;
        currency: string;
      }>(
        "SELECT event_key,kind,order_number,recipient,amount,currency FROM order_notification_outbox WHERE legacy_event='retry-identity'",
      )
      .one();
    storage.sql.exec("DELETE FROM order_notification_outbox WHERE event_key=?", row.event_key);
    // The old code retries only after a confirmed retryable API failure, with these exact columns.
    storage.sql.exec(
      "INSERT INTO order_notification_outbox(event_key,kind,order_number,recipient,amount,currency,due_at,attempts) VALUES(?,?,?,?,?,?,?,1)",
      row.event_key,
      row.kind,
      row.order_number,
      row.recipient,
      row.amount,
      row.currency,
      now + 10000,
    );
    expect(storage.sql.exec("SELECT id FROM workday_notice WHERE id=?", row.event_key).toArray()).toEqual([]);
    expect(
      storage.sql.exec("SELECT outcome,attempts FROM workday_notice_delivery WHERE event='retry-identity'").one(),
    ).toEqual({ outcome: "queued", attempts: 1 });
    expect(
      storage.sql.exec("SELECT legacy_event FROM order_notification_outbox WHERE event_key=?", row.event_key).one(),
    ).toEqual({ legacy_event: "retry-identity" });
  });
});
