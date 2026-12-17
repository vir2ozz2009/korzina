import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { calendarDate, shopDateTime } from "../../../src/shared/datetime";
import { recoveredSnapshot } from "../../backup/recovery-snapshot";
import { setupPlatform } from "../../testing/platform";
import { botFixtureKey } from "../../testing/shop-bot";
import { catalogStub } from "../catalog/testing";
import { sendOrderNotifications } from "../seller-orders/notifications";
import { processRegularDue } from "./reminders";
import { changeRegularPeriod, countdown, subscription } from "./service";
import { disableFromTelegram } from "./telegram";
import { add, clock, purchase, select, setup, zone } from "./testing";

beforeAll(setupPlatform);
afterEach(() => vi.unstubAllGlobals());
it("T04/08/12/13/19: calendar periods/DST, missed dates and restored watermarks never replay", () => {
  for (const period of [7, 14, 30]) {
    const created = Date.parse("2026-12-03T02:00:00Z"),
      due = countdown(created, period, zone);
    expect(due.date).toBe(calendarDate("2026-12-03", period));
    expect(shopDateTime(due.at, zone).time).toBe("10:00");
    expect(due.throughDate).toBe(calendarDate(due.date, period - 1));
  }
  expect(
    shopDateTime(countdown(Date.parse("2026-03-01T12:00Z"), 7, "America/New_York").at, "America/New_York").time,
  ).toBe("10:00");
  const restored = recoveredSnapshot({
    version: 1,
    schema: "test",
    tables: [{ name: "regular_subscriptions", columns: ["processed", "due_at"], rows: [[0, 1]] }],
  });
  expect(restored.tables[0].rows).toEqual([[1, null]]);
});
it("T11/13/16/17: safe transport retry keeps one grant; callback checks identity/token and cancels current countdown", async () => {
  const f = await setup(15108);
  await add(f.headers);
  await select(f.headers);
  const { order } = await purchase(f.headers);
  await clock(f.subject, "2026-12-03T02:00:00Z");
  const calls = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json(
        { ok: false, error_code: 429, description: "Too Many Requests", parameters: { retry_after: 1 } },
        { status: 429 },
      ),
    )
    .mockResolvedValue(Response.json({ ok: true, result: { message_id: 1 } }));
  vi.stubGlobal("fetch", calls);
  await runInDurableObject(catalogStub(), async (_instance, ctx) => {
    const storage = ctx.storage,
      now = Date.parse("2026-12-10T03:00:00Z");
    storage.sql.exec("DELETE FROM order_notification_outbox");
    storage.sql.exec("DELETE FROM workday_notice");
    storage.sql.exec("UPDATE settings SET value=? WHERE key='seller_notification_watermark'", String(order.number));
    processRegularDue(storage, zone, true, true, now);
    const offer = subscription(storage, f.subject)?.offer_id;
    await sendOrderNotifications(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, now);
    expect(
      storage.sql
        .exec<{ attempts: number }>(
          "SELECT d.attempts FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event WHERE e.kind='regular'",
        )
        .one().attempts,
    ).toBe(1);
    await sendOrderNotifications(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, now + 60000);
    expect(calls).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(calls.mock.calls[1]?.[1]?.body)).text.split("\n")[0]).toBe("Демо-магазин");
    expect(subscription(storage, f.subject)?.offer_id).toBe(offer);
    expect(
      storage.sql
        .exec(
          "SELECT d.event FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event WHERE e.kind='regular' AND (d.outcome IS NULL OR d.outcome='queued')",
        )
        .toArray(),
    ).toEqual([]);
    const row = subscription(storage, f.subject);
    if (!row) throw new Error("Missing preference");
    expect(disableFromTelegram(ctx, "15109", row.token)).toBe(false);
    expect(disableFromTelegram(ctx, "15108", crypto.randomUUID())).toBe(false);
    expect(disableFromTelegram(ctx, "15108", row.token)).toBe(true);
    expect(disableFromTelegram(ctx, "15108", row.token)).toBe(true);
    expect(subscription(storage, f.subject)?.offer_id).toBe(offer);
  });
});
it("T05/12/14/18: missed days, 0%, disabled promotions and changed period never backfill a discount", async () => {
  const f = await setup(15110);
  await add(f.headers);
  await select(f.headers);
  await purchase(f.headers);
  await clock(f.subject, "2026-12-03T02:00:00Z");
  await runInDurableObject(catalogStub(), (_instance, { storage }) => {
    const now = Date.parse("2026-12-11T03:00Z");
    processRegularDue(storage, zone, true, true, now);
    expect(subscription(storage, f.subject)).toMatchObject({ processed: 1, issued: 0, offer_id: null });
    changeRegularPeriod(storage, f.subject, 30, 1, zone, now);
    expect(subscription(storage, f.subject)?.due_at).toBeNull();
    storage.sql.exec(
      "UPDATE regular_subscriptions SET processed=0,due_at=?,period=7 WHERE customer=?",
      now - 86400000,
      f.subject,
    );
    processRegularDue(storage, zone, true, false, now - 86400000);
    expect(subscription(storage, f.subject)?.offer_id).toBeNull();
    expect(
      storage.sql
        .exec(
          "SELECT d.event FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event WHERE e.kind='regular' AND (d.outcome IS NULL OR d.outcome='queued')",
        )
        .toArray(),
    ).toHaveLength(1);
  });
});
