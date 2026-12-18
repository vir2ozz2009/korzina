import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { AuthSecrets } from "../../auth/config";
import { setupPlatform } from "../../testing/platform";
import { botFixtureKey } from "../../testing/shop-bot";
import { catalogStub } from "../catalog/testing";
import { telegramMock } from "./notification.testing";
import { reminderFixture, reminderOrder } from "./notification-reminders.testing";

beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("D-NM-1-01: alarm сохраняет 15/30 минут через уборку и разрыв слотов, включая собственного покупателя", async () => {
  const f = await reminderFixture();
  const mock = telegramMock();
  // Keep alarms ahead of the runtime's real clock (past alarm times are clamped).
  const date = new Date(Date.now() + 7 * 86400000);
  date.setUTCHours(6, 2, 23, 278); // 13:02 магазина, как №67
  const start = date.getTime();
  const clock = vi.spyOn(Date, "now").mockReturnValue(start);
  const stub = catalogStub();
  const numbers = await runInDurableObject(stub, async (instance, { storage }) => {
    // Only supply the fixture encryption key; the production alarm and dispatch remain intact.
    (instance as unknown as { env: AuthSecrets }).env.ENCRYPTION_KEY = botFixtureKey;
    const b = reminderOrder(storage, f.number, start, true);
    const a = reminderOrder(storage, f.number, start);
    storage.sql.exec("UPDATE orders SET customer=? WHERE number IN (?,?)", `telegram:${f.chat}`, a, b);
    storage.sql.exec("UPDATE orders SET status='accepted' WHERE number=?", b);
    storage.sql.exec("DELETE FROM settings WHERE key='seller_receiving_hours'");
    const days = Object.fromEntries(
      ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((d) => [
        d,
        [
          { start: "10:00", end: "12:00", capacity: 4 },
          { start: "14:00", end: "16:00", capacity: 4 },
        ],
      ]),
    );
    storage.sql.exec(
      "UPDATE settings SET value=json_set(value,'$.delivery.days',json(?)) WHERE key='receiving_schedule'",
      JSON.stringify(days),
    );
    storage.sql.exec("INSERT INTO sessions VALUES('cleanup-before-reminder','test','guest',?)", start + 300000);
    // Start with the ordinary short wakeup, never call a notification sender directly.
    await storage.setAlarm(start + 1000);
    return { a, b };
  });
  const tick = async (offset: number) => {
    clock.mockReturnValue(start + offset);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
  };
  const alarm = () => runInDurableObject(stub, (_, { storage }) => storage.getAlarm());
  await tick(1000);
  expect(mock.requests).toHaveLength(0);
  expect(await alarm()).toBe(start + 300000);
  await tick(300000); // rescheduleCleanup must not lose the reminder deadline
  expect(await alarm()).toBe(start + 900000);
  await tick(899999);
  expect(mock.requests).toHaveLength(0);
  expect(await alarm()).toBeLessThanOrEqual(start + 901000);
  await tick(900000);
  expect(mock.requests.filter((r) => r.method === "sendMessage").map((r) => r.body.text)).toEqual([
    expect.stringContaining(`🟡 Заказ №${numbers.a} ждёт принятия`),
  ]);
  expect(await alarm()).toBe(start + 1800000);
  await tick(1799999);
  expect(mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(1);
  await tick(1800000);
  expect(mock.requests.filter((r) => r.method === "sendMessage").map((r) => r.body.text)).toEqual([
    expect.stringContaining(`Заказ №${numbers.a} ждёт принятия`),
    expect.stringContaining(`🟡 Чек по заказу №${numbers.b} ждёт проверки`),
  ]);
  await runInDurableObject(stub, (_, { storage }) => {
    storage.sql.exec("UPDATE orders SET status='accepted' WHERE number=?", numbers.a);
    storage.sql.exec("UPDATE orders SET payment_status='confirmed' WHERE number=?", numbers.b);
  });
  await tick(2700000);
  expect(mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(2);
});
