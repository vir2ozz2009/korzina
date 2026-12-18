import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import { notificationSecrets, notificationShop, telegramMock } from "./notification.testing";
import { nextReminderOpening } from "./notification-reminders";
import { reminderNow as now, reminderFixture, reminderOrder } from "./notification-reminders.testing";
import { recordReceiptWaits } from "./notification-waits";
import { sendWorkdayNotifications } from "./workday-notifications";

beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const send = (s: DurableObjectStorage, at: number) =>
  sendWorkdayNotifications(s, notificationSecrets(), notificationShop, at);
it.each([
  [["orders"], true, false],
  [["payments"], false, true],
  [["orders", "payments"], true, true],
] as const)("А-14/21: права %j разделяют причины и не дублируют темы", async (permissions, accept, receipt) => {
  const f = await reminderFixture([...permissions]),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const number = reminderOrder(storage, f.number, now, true);
    await send(storage, now + 1800000);
    expect(mock.requests).toHaveLength(1);
    expect(String(mock.requests[0].body.text).includes("ждёт принятия")).toBe(accept);
    expect(String(mock.requests[0].body.text).includes("ждёт проверки")).toBe(receipt);
    if (!receipt) expect(JSON.stringify(mock.requests)).not.toContain("Проверить чек");
    if (!accept) expect(mock.requests[0].body.text).not.toContain("Самовывоз");
    await env.PLATFORM.prepare("UPDATE memberships SET permissions='[]',revoked_at=? WHERE account_id=? AND shop_id=?")
      .bind(now, f.seller.accountId, notificationShop)
      .run();
    const token = `revoked:${number}`;
    storage.sql.exec("UPDATE orders SET proof_media_id=? WHERE number=?", token, number);
    recordReceiptWaits(storage);
    storage.sql.exec("UPDATE notification_waits SET created_at=? WHERE token=?", now + 1800000, token);
    storage.sql.exec("DELETE FROM workday_notice WHERE kind='receipt'");
    await send(storage, now + 3600000);
    expect(mock.requests).toHaveLength(1);
  });
});
it("А-13: замена до порога гасит старый чек, повтор той же версии не сбрасывает время", async () => {
  const f = await reminderFixture(["payments"]),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const number = reminderOrder(storage, f.number, now, true);
    storage.sql.exec("UPDATE orders SET proof_media_id='replacement-before' WHERE number=?", number);
    recordReceiptWaits(storage);
    storage.sql.exec("UPDATE notification_waits SET created_at=? WHERE token='replacement-before'", now + 1200000);
    storage.sql.exec("UPDATE orders SET proof_media_id='replacement-before' WHERE number=?", number);
    storage.sql.exec("DELETE FROM workday_notice");
    await send(storage, now + 1800000);
    expect(mock.requests).toHaveLength(0);
    await send(storage, now + 3000000);
    expect(mock.requests).toHaveLength(1);
  });
});
it("А-16: общие часы/пояс пересчитывают ожидание; pickup, подготовка, пауза не сдвигают", async () => {
  const f = await reminderFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    reminderOrder(storage, f.number);
    storage.sql.exec(
      "UPDATE settings SET value=json_set(value,'$.delivery.days',json('{}')) WHERE key='receiving_schedule'",
    );
    await send(storage, now + 900000);
    expect(mock.requests).toHaveLength(0);
    expect(
      storage.sql.exec("SELECT due_at FROM notification_waits WHERE kind='reminder.accept'").one().due_at,
    ).toBeNull();
    storage.sql.exec(
      "UPDATE settings SET value=json_set(value,'$.timeZone','Europe/Moscow','$.delivery.days.thu',json('[{\"start\":\"09:00\",\"end\":\"20:00\"}]'),'$.delivery.preparationMinutes',1440,'$.pickup.days.thu',json('[{\"start\":\"11:00\",\"end\":\"18:00\"}]')) WHERE key='receiving_schedule'",
    );
    expect(nextReminderOpening(storage, Date.parse("2026-12-17T05:00:00Z"))).toBe(Date.parse("2026-12-17T06:00:00Z"));
    await send(storage, Date.parse("2026-12-17T05:59:59Z"));
    expect(mock.requests).toHaveLength(0);
    await send(storage, Date.parse("2026-12-17T06:00:00Z"));
    expect(mock.requests).toHaveLength(1);
  });
});
it("А-05/20/21: решение во время подготовки карточки прекращает внешнюю отправку", async () => {
  const f = await reminderFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const number = reminderOrder(storage, f.number);
    // Reproduce an intervening order command at the final external-delivery boundary.
    const { deliverNotification } = await import("./notification-delivery");
    const { prepareReminders } = await import("./notification-reminders");
    await prepareReminders(storage, now + 900000);
    const event = storage.sql
      .exec<import("./notification-model").Notice>("SELECT * FROM workday_notice WHERE kind='reminder.accept'")
      .one();
    storage.sql.exec(
      "INSERT INTO workday_notice_delivery(event,recipient,due_at,bot) VALUES(?,?,?,?)",
      event.id,
      f.chat,
      now,
      f.bot.id,
    );
    storage.sql.exec("UPDATE orders SET status='accepted',version=version+1 WHERE number=?", number);
    await deliverNotification(
      storage,
      notificationSecrets(),
      notificationShop,
      f.bot,
      "fixture-token",
      [{ ...event, chat: f.chat, attempts: 0, bot: f.bot.id }],
      { ...event, chat: f.chat, attempts: 0, bot: f.bot.id },
      { text: "stale", sound: true, revision: 0 },
      now + 900000,
      ["orders"],
    );
    expect(mock.requests).toHaveLength(0);
  });
});

it("D-NM-1-01: сохранённые общие часы важнее слотов, вместимости и отдельных часов самовывоза", async () => {
  const f = await reminderFixture();
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    reminderOrder(storage, f.number);
    const at = Date.parse("2026-12-18T06:17:23.278Z"); // 13:17, между слотами
    storage.sql.exec(
      'UPDATE settings SET value=json_set(value,\'$.delivery.days.fri\',json(\'[{"start":"14:00","end":"16:00","capacity":1}]\'),\'$.pickup.days.fri\',json(\'[{"start":"09:00","end":"20:00"}]\')) WHERE key=\'receiving_schedule\'',
    );
    const hours = { delivery: { days: { fri: [{ start: "10:00", end: "16:00" }] } }, closedDates: [] as string[] };
    const save = () =>
      storage.sql.exec(
        "INSERT INTO settings(key,value) VALUES('seller_receiving_hours',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        JSON.stringify(hours),
      );
    save();
    expect(nextReminderOpening(storage, at)).toBe(at);
    hours.closedDates = ["2026-12-18"];
    save();
    expect(nextReminderOpening(storage, at)).toBe(Date.parse("2026-12-25T03:00:00Z"));
    hours.delivery.days.fri = [];
    save();
    expect(nextReminderOpening(storage, at)).toBeNull();
    storage.sql.exec("DELETE FROM settings WHERE key='seller_receiving_hours'");
    storage.sql.exec("UPDATE settings SET value=json_remove(value,'$.delivery') WHERE key='receiving_schedule'");
    expect(nextReminderOpening(storage, at)).toBeNull(); // pickup cannot invent general hours
  });
});
