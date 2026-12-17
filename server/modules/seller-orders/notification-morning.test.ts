import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import { buyerNotice, notificationSecrets, notificationShop, telegramMock } from "./notification.testing";
import { reminderFixture, reminderOrder } from "./notification-reminders.testing";
import { sendWorkdayNotifications } from "./workday-notifications";

beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const morning = Date.parse("2026-12-17T02:00:00Z");
const send = (s: DurableObjectStorage, at: number) =>
  sendWorkdayNotifications(s, notificationSecrets(), notificationShop, at);
function receiving(
  storage: DurableObjectStorage,
  number: number,
  date: string | null,
  assigned = morning - 60000,
  slot = "10:00-12:00",
) {
  storage.sql.exec(
    "UPDATE orders SET status='accepted',snapshot=json_set(snapshot,'$.time',json(?)) WHERE number=?",
    JSON.stringify(date ? { date, slotId: slot } : null),
    number,
  );
  storage.sql.exec(
    "UPDATE notification_waits SET assigned_at=? WHERE order_number=? AND kind='reminder.morning'",
    assigned,
    number,
  );
}
it("А-17/19: 09:00 магазина — новая тихая карточка, адрес снимка, только открыть, свёртка; перенос не повторяет", async () => {
  const f = await reminderFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const number = reminderOrder(storage, f.number, morning - 86400000);
    receiving(storage, number, "2026-12-17");
    buyerNotice(storage, number, "previous", "watch", morning - 60000);
    await send(storage, morning - 1);
    expect(mock.requests).toHaveLength(1);
    await send(storage, morning);
    expect(mock.requests.map((r) => r.method)).toEqual(["sendMessage", "sendMessage", "editMessageText"]);
    expect(mock.requests[1].body).toMatchObject({
      disable_notification: true,
      text: expect.stringContaining("Сегодня 10:00–12:00 · Самовывоз"),
      reply_markup: { inline_keyboard: [[{ text: "Открыть заказ" }]] },
    });
    const text = String(mock.requests[1].body.text);
    expect(text).toContain("45 Lê Lợi");
    expect(text).not.toMatch(/[🟡✅❌💬]/u);
    receiving(storage, number, "2026-12-18");
    await send(storage, morning + 86400000);
    expect(mock.requests).toHaveLength(3);
  });
});
it.each(["today", "cancelled", "completed", "ready", "no-day", "late", "next-day"])(
  "А-18/19: %s — утро не отправляется",
  async (reason) => {
    const f = await reminderFixture(),
      mock = telegramMock();
    await runInDurableObject(catalogStub(), async (_, { storage }) => {
      const number = reminderOrder(storage, f.number, reason === "today" ? morning - 3600000 : morning - 86400000);
      receiving(
        storage,
        number,
        reason === "no-day" ? null : "2026-12-17",
        reason === "late" ? morning + 1 : morning - 60000,
      );
      if (["cancelled", "completed", "ready"].includes(reason))
        storage.sql.exec("UPDATE orders SET status=? WHERE number=?", reason, number);
      await send(storage, reason === "next-day" ? morning + 86400000 : morning + 1000);
      expect(mock.requests).toHaveLength(0);
    });
  },
);
it("А-18/19: перенос до 9, день без интервала и отсутствующий адрес не заимствуются из магазина", async () => {
  const f = await reminderFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const number = reminderOrder(storage, f.number, morning - 86400000);
    receiving(storage, number, "2026-12-18");
    await send(storage, morning - 60000);
    receiving(storage, number, "2026-12-17", morning - 30000, "");
    storage.sql.exec(
      "UPDATE orders SET snapshot=json_remove(snapshot,'$.fulfillment.pickup.address') WHERE number=?",
      number,
    );
    await send(storage, morning);
    expect(mock.requests).toHaveLength(1);
    expect(mock.requests[0].body.text).toContain("Сегодня в течение дня · Самовывоз\n");
    expect(mock.requests[0].body.text).not.toContain("45 Lê Lợi");
  });
});
