import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import { buyerEvent } from "./buyer-notification-event";
import {
  buyerNotice,
  notificationFixture,
  notificationSecrets,
  notificationShop,
  telegramMock,
} from "./notification.testing";
import type { Notice } from "./notification-model";
import { rowFor } from "./notification-model";
import { sendWorkdayNotifications } from "./workday-notifications";

beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("ДО-03: одна карточка, тихая правка, затем новая звуковая и свёртка прежней", async () => {
  const { number } = await notificationFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const now = Date.now();
    buyerNotice(storage, number, "first", "new", now);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    storage.sql.exec("UPDATE orders SET payment_status='confirmed' WHERE number=?", number);
    buyerNotice(storage, number, "payment", "paid", now);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    expect(mock.requests.map((r) => r.method)).toEqual(["sendMessage", "editMessageText"]);
    expect(mock.requests[1].body.message_id).toBe(1);
    storage.sql.exec("UPDATE orders SET status='ready' WHERE number=?", number);
    buyerNotice(storage, number, "ready", "ready", now);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    expect(mock.requests.map((r) => r.method)).toEqual([
      "sendMessage",
      "editMessageText",
      "sendMessage",
      "editMessageText",
    ]);
    expect(mock.requests[2].body.disable_notification).toBe(false);
    expect(mock.requests[3].body).toMatchObject({
      message_id: 1,
      text: `Заказ №${number} · обновление ниже`,
      reply_markup: { inline_keyboard: [] },
    });
    expect(storage.sql.exec("SELECT message_id,collapse_outcome FROM notification_cards").one()).toEqual({
      message_id: 2,
      collapse_outcome: "sent",
    });
  });
});
it.each([299999, 300000, 300001])("ДО-02: порог %i мс считается по принятию, не по обработке", async (elapsed) => {
  const { number } = await notificationFixture();
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const now = Date.now();
    storage.sql.exec("UPDATE orders SET status='accepted',created_at=? WHERE number=?", now, number);
    buyerNotice(storage, number, "boundary", "order.accept", now + elapsed);
    const event = storage.sql.exec<Notice>("SELECT * FROM workday_notice WHERE id='boundary'").one();
    expect(buyerEvent(storage, event, rowFor(storage, number)!, now + 900000)?.sound).toBe(elapsed > 300000);
  });
});
it("ДО-18: 429 учитывает Retry-After; неизвестный send после потери ответа не оживает", async () => {
  const { number } = await notificationFixture(),
    mock = telegramMock();
  mock.fetch
    .mockImplementationOnce(async () => Response.json({ ok: false, parameters: { retry_after: 120 } }, { status: 429 }))
    .mockRejectedValueOnce(new TypeError("lost response"));
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const now = Date.now();
    buyerNotice(storage, number, "unknown", "new", now);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    expect(storage.sql.exec("SELECT outcome,due_at FROM workday_notice_delivery").one()).toMatchObject({
      outcome: "queued",
      due_at: now + 120000,
    });
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now + 119999);
    expect(mock.fetch).toHaveBeenCalledTimes(1);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now + 120000);
    expect(storage.sql.exec("SELECT outcome FROM workday_notice_delivery").one().outcome).toBe("unknown");
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now + 240000);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now + 86400001);
    expect(mock.fetch).toHaveBeenCalledTimes(2);
    expect(storage.sql.exec("SELECT outcome FROM workday_notice_delivery").one().outcome).toBe("unknown");
  });
});
it("ДО-19: сбой свёртки не меняет sent и не создаёт третью отправку", async () => {
  const { number } = await notificationFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const now = Date.now();
    buyerNotice(storage, number, "first", "new", now);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    storage.sql.exec("UPDATE orders SET status='ready' WHERE number=?", number);
    buyerNotice(storage, number, "sound", "ready", now);
    const base = mock.fetch.getMockImplementation()!;
    mock.fetch.mockImplementation(async (url, init) =>
      String(url).endsWith("editMessageText") ? Response.json({ ok: false }, { status: 400 }) : base(url, init),
    );
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now + 1000);
    expect(mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(2);
    expect(storage.sql.exec("SELECT outcome FROM workday_notice_delivery WHERE event='sound'").one().outcome).toBe(
      "sent",
    );
    expect(storage.sql.exec("SELECT collapse_outcome FROM notification_cards").one().collapse_outcome).toBe("failed");
  });
});
it("ДО-20: отмена подавляет неотправленную готовность и её кнопку маршрута", async () => {
  const { number } = await notificationFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const now = Date.now();
    storage.sql.exec("UPDATE orders SET status='cancelled' WHERE number=?", number);
    buyerNotice(storage, number, "stale", "ready", now);
    buyerNotice(storage, number, "cancel", "order.cancel", now);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    expect(mock.requests).toHaveLength(1);
    expect(mock.requests[0].body.text).toContain("Магазин отменил заказ");
    expect(JSON.stringify(mock.requests)).not.toContain("Маршрут");
  });
});
it("ДО-26: уборка оставляет исходы и идентичность, удаляет детали и не планирует пустую очередь", async () => {
  const { number } = await notificationFixture(),
    mock = telegramMock();
  mock.fetch.mockRejectedValueOnce(new TypeError("lost response"));
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const now = Date.now();
    buyerNotice(storage, number, "retained", "new", now);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    storage.sql.exec("UPDATE workday_notice SET actor='retired',amount=123,currency='VND' WHERE id='retained'");
    await storage.deleteAlarm();
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now + 86400001);
    expect(storage.sql.exec("SELECT id,actor,amount,currency FROM workday_notice WHERE id='retained'").one()).toEqual({
      id: "retained",
      actor: null,
      amount: 0,
      currency: "",
    });
    expect(storage.sql.exec("SELECT outcome FROM workday_notice_delivery WHERE event='retained'").one().outcome).toBe(
      "unknown",
    );
    expect(await storage.getAlarm()).toBeNull();
    expect(mock.fetch).toHaveBeenCalledTimes(1);
  });
});
