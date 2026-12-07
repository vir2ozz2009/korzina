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
import { chatSummary, type Notice, rowFor } from "./notification-model";
import { sendWorkdayNotifications } from "./workday-notifications";

beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it.each([-10000, 10000])("ДО-08: замена с разницей %i не прерывает live и сохраняет знак суммы", async (delta) => {
  const { number } = await notificationFixture();
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const now = Date.now();
    const line = { name: "Учебный товар", unit: "шт.", quantity: 1, totalMinor: 50000 };
    storage.sql.exec(
      "UPDATE orders SET snapshot=json_set(snapshot,'$.currency','RUB'),fulfillment_state=? WHERE number=?",
      JSON.stringify({
        composition: {
          id: "proposal",
          expiresAt: now + 30000,
          lines: [
            {
              id: "line",
              status: "pending",
              before: line,
              after: { ...line, totalMinor: 50000 + delta },
              deltaMinor: delta,
            },
          ],
        },
      }),
      number,
    );
    buyerNotice(storage, number, "difference", "composition.proposed", now);
    const event = storage.sql.exec<Notice>("SELECT * FROM workday_notice WHERE id='difference'").one();
    const order = rowFor(storage, number);
    if (!order) throw new Error("Missing fixture order");
    expect(buyerEvent(storage, event, order, now)?.title).toContain(`Разница: ${delta < 0 ? "−" : "+"}100 ₽`);
  });
});
it("ДО-11–12: фиксированные 60 секунд, прочитанные исключаются, следующая серия не повторяет старые реплики", async () => {
  const { number } = await notificationFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const now = Date.now(),
      ids: number[] = [];
    for (let i = 0; i < 5; i++)
      ids.push(
        storage.sql
          .exec<{ id: number }>(
            "INSERT INTO buyer_order_events(order_number,actor,event,created_at,details) VALUES(?,'seller','chat.seller',?,?) RETURNING id",
            number,
            now + (i === 4 ? 59000 : i * 1000),
            JSON.stringify({ text: `Реплика ${i + 1}` }),
          )
          .one().id,
      );
    buyerNotice(storage, number, "chat-window", "chat", now);
    storage.sql.exec("UPDATE workday_notice SET due_at=? WHERE id='chat-window'", now + 60000);
    storage.sql.exec("UPDATE order_chat SET buyer_seen=? WHERE order_number=?", ids[2], number);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now + 59999);
    expect(mock.requests).toHaveLength(0);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now + 60000);
    expect(mock.requests).toHaveLength(1);
    expect(mock.requests[0].body.text).toContain("2 новых сообщения\nРеплика 5");
    const id = storage.sql
      .exec<{ id: number }>(
        "INSERT INTO buyer_order_events(order_number,actor,event,created_at,details) VALUES(?,'seller','chat.seller',?,'{}') RETURNING id",
        number,
        now + 61000,
      )
      .one().id;
    buyerNotice(storage, number, "next-window", "chat", now + 61000);
    storage.sql.exec("UPDATE workday_notice SET due_at=? WHERE id='next-window'", now + 121000);
    const notice = storage.sql.exec<Notice>("SELECT * FROM workday_notice WHERE id='next-window'").one();
    expect(chatSummary(storage, notice)).toBe("1 новое сообщение\nФото");
    storage.sql.exec("UPDATE order_chat SET buyer_seen=? WHERE order_number=?", id, number);
    expect(chatSummary(storage, notice)).toBeUndefined();
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now + 121000);
    expect(mock.requests).toHaveLength(1);
  });
});
it("ДО-05: возврат сообщает сумму проведённой операции и оставшееся обязательство", async () => {
  const { number, customer } = await notificationFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const now = Date.now();
    storage.sql.exec(
      "UPDATE orders SET status='accepted',snapshot=json_set(snapshot,'$.totalMinor',70000,'$.currency','RUB'),fulfillment_state=? WHERE number=?",
      JSON.stringify({ finance: { paidMinor: 100000, returnedMinor: 10000, waivedMinor: 0, debtOpened: false } }),
      number,
    );
    const { id } = storage.sql
      .exec<{ id: number }>(
        "INSERT INTO buyer_order_events(order_number,actor,event,created_at,details) VALUES(?,'seller','order.markRefundReturned',?,'{\"amountMinor\":10000}') RETURNING id",
        number,
        now,
      )
      .one();
    storage.sql.exec(
      "INSERT INTO seller_money_operations(id,number,occurred_at,currency,kind,amount_minor) VALUES(?,?,?,'RUB','returned',10000)",
      id,
      number,
      now,
    );
    expect(storage.sql.exec("SELECT customer FROM orders WHERE number=?", number).one().customer).toBe(customer);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    expect(mock.requests).toHaveLength(1);
    expect(mock.requests[0].body.text).toContain("Вернули 100 ₽");
    expect(mock.requests[0].body.text).toContain("Магазин вернёт вам 200 ₽");
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now + 1000);
    expect(mock.requests).toHaveLength(1);
  });
});
