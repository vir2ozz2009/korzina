import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import { notificationSecrets, notificationShop, telegramMock } from "./notification.testing";
import { notificationQueue } from "./notification-queue";
import { reminderNow as now, reminderFixture, reminderOrder } from "./notification-reminders.testing";
import { recordReceiptWaits } from "./notification-waits";
import { sendWorkdayNotifications } from "./workday-notifications";

beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const send = (storage: DurableObjectStorage, at: number) =>
  sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, at);

it("А-11/20/22: атомарное ожидание нового заказа, порог 15 мин, один повтор при двух обработчиках", async () => {
  const fixture = await reminderFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    expect(storage.sql.exec("SELECT * FROM notification_waits").toArray()).toEqual([]); // pre-existing history is not enrolled
    const number = reminderOrder(storage, fixture.number);
    expect(storage.sql.exec("SELECT kind FROM notification_waits WHERE order_number=?", number).toArray()).toEqual([
      { kind: "reminder.accept" },
      { kind: "reminder.morning" },
    ]);
    await send(storage, now + 899999);
    expect(mock.requests).toHaveLength(0);
    await Promise.all([send(storage, now + 900000), send(storage, now + 900000)]);
    expect(mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(1);
    expect(mock.requests[0].body).toMatchObject({
      text: expect.stringContaining(`🟡 Заказ №${number} ждёт принятия`),
      disable_notification: false,
    });
    await send(storage, now + 1800000);
    expect(mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(1);
  });
});
it.each(["accepted", "cancelled"])("А-11: %s до порога, правка/откат не возрождают принятие", async (status) => {
  const f = await reminderFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const number = reminderOrder(storage, f.number);
    storage.sql.exec("UPDATE orders SET status=? WHERE number=?", status, number);
    storage.sql.exec("UPDATE orders SET status='placed',version=version+1 WHERE number=?", number);
    await send(storage, now + 900000);
    expect(mock.requests).toHaveLength(0);
  });
});
it("А-12/13: принятый заказ с чеком, замена и доплата имеют отдельные 30 минут", async () => {
  const f = await reminderFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const number = reminderOrder(storage, f.number, now, true);
    storage.sql.exec("UPDATE orders SET status='accepted' WHERE number=?", number);
    await send(storage, now + 1799999);
    expect(mock.requests).toHaveLength(0);
    await send(storage, now + 1800000);
    expect(mock.requests[0].body.text).toContain(`🟡 Чек по заказу №${number} ждёт проверки`);
    storage.sql.exec("UPDATE orders SET proof_media_id='replacement' WHERE number=?", number);
    recordReceiptWaits(storage);
    storage.sql.exec("UPDATE notification_waits SET created_at=? WHERE token='replacement'", now + 1200000);
    storage.sql.exec("DELETE FROM workday_notice WHERE kind='receipt'");
    await send(storage, now + 2999999);
    expect(mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(1);
    await send(storage, now + 3000000);
    expect(mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(2);
    storage.sql.exec(
      "UPDATE orders SET payment_status='confirmed',fulfillment_state=? WHERE number=?",
      JSON.stringify({ topUp: { id: "due", status: "pending_review", proof: "topup" } }),
      number,
    );
    recordReceiptWaits(storage);
    storage.sql.exec("UPDATE notification_waits SET created_at=? WHERE token='topup'", now + 3600000);
    storage.sql.exec("DELETE FROM workday_notice WHERE kind='receipt'");
    await send(storage, now + 5399999);
    expect(mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(2);
    await send(storage, now + 5400000);
    expect(mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(3);
  });
});
it("А-14: совпавшие причины одному адресату объединены с обеими задачами", async () => {
  const f = await reminderFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const number = reminderOrder(storage, f.number, now, true);
    await send(storage, now + 1800000);
    expect(mock.requests).toHaveLength(1);
    expect(mock.requests[0].body.text).toContain(`Заказ №${number} ждёт принятия`);
    expect(mock.requests[0].body.text).toContain(`Чек по заказу №${number} ждёт проверки`);
  });
});
it("А-15/16: общие часы, выходные, отсутствие часов и смена пояса; pickup и подготовка не влияют", async () => {
  const f = await reminderFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const night = Date.parse("2026-12-17T12:50:00Z"),
      number = reminderOrder(storage, f.number, night);
    await send(storage, night + 900000);
    expect(mock.requests).toHaveLength(0);
    expect(
      storage.sql.exec<{ due_at: number }>("SELECT due_at FROM notification_waits WHERE kind='reminder.accept'").one()
        .due_at,
    ).toBe(Date.parse("2026-12-18T02:00:00Z"));
    storage.sql.exec(
      "UPDATE settings SET value=json_set(value,'$.delivery.closedDates',json('[\"2026-12-18\"]')) WHERE key='receiving_schedule'",
    );
    await send(storage, Date.parse("2026-12-18T02:00:00Z"));
    expect(mock.requests).toHaveLength(0);
    await send(storage, Date.parse("2026-12-19T02:00:00Z"));
    expect(mock.requests).toHaveLength(1);
    expect(mock.requests[0].body.text).toContain(`Заказ №${number}`);
  });
});
it("А-20: unknown не повторяется после рестарта/уборки; отказ 429 повторяется", async () => {
  const f = await reminderFixture(),
    mock = telegramMock();
  mock.fetch
    .mockImplementationOnce(async () => Response.json({ ok: false, parameters: { retry_after: 120 } }, { status: 429 }))
    .mockRejectedValueOnce(new TypeError("lost response"));
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    reminderOrder(storage, f.number);
    await send(storage, now + 900000);
    await send(storage, now + 1019999);
    expect(mock.fetch).toHaveBeenCalledTimes(1);
    await send(storage, now + 1020000);
    expect(mock.fetch).toHaveBeenCalledTimes(2);
    await send(storage, now + 1100000);
    await send(storage, now + 86400001);
    expect(mock.fetch).toHaveBeenCalledTimes(2);
  });
});

it("А-22: ожидания и новые чеки читаются по индексам; уборка сохраняет терминальную идентичность", async () => {
  const f = await reminderFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    reminderOrder(storage, f.number);
    const plans = [
      "EXPLAIN QUERY PLAN SELECT id FROM notification_waits WHERE state IN ('waiting','queued') AND due_at<=1 ORDER BY due_at LIMIT 40",
      "EXPLAIN QUERY PLAN SELECT id FROM workday_notice WHERE kind='receipt' AND rowid>1 ORDER BY rowid LIMIT 40",
    ];
    expect(JSON.stringify(storage.sql.exec(plans[0]).toArray())).toContain("notification_waits_due");
    expect(JSON.stringify(storage.sql.exec(plans[1]).toArray())).toContain("notification_receipt_cursor");
    await send(storage, now + 900000);
    await send(storage, now + 86400001);
    expect(
      storage.sql.exec("SELECT state,created_at,token FROM notification_waits WHERE kind='reminder.accept'").one(),
    ).toMatchObject({ state: "done", created_at: 0, token: null });
    await send(storage, now + 86410000);
    expect(mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(1);
  });
});

it("А-14/20: граница порции не разделяет две причины одного получателя", async () => {
  await reminderFixture();
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    for (let i = 1; i <= 101; i++) {
      const number = i < 100 ? i : 1000;
      storage.sql.exec(
        "INSERT INTO workday_notice(id,kind,order_number,created_at,expires_at,expanded) VALUES(?,'reminder.accept',?,?,?,1)",
        `batch:${i}`,
        number,
        now,
        now + 86400000,
      );
      storage.sql.exec(
        "INSERT INTO workday_notice_delivery(event,recipient,due_at) VALUES(?,'990000444',?)",
        `batch:${i}`,
        now,
      );
    }
    const queue = notificationQueue(storage, now);
    expect(queue).toHaveLength(101);
    expect(queue.filter((event) => event.order_number === 1000)).toHaveLength(2);
  });
});
