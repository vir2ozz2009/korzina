import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import { buyerEvent } from "./buyer-notification-event";
import { buyerNotice, notificationFixture } from "./notification.testing";
import { orderCard } from "./notification-card";
import { type Notice, rowFor } from "./notification-model";
import { colleagueEvent, telegramEvent } from "./notification-text";

beforeAll(setupPlatform);
it.each([
  ["Доплатите 10 ₽", "🟡"],
  ["Чек не подошёл", "🟡"],
  ["Магазин предлагает замену", "🟡"],
  ["Подойдёт другое время?", "🟡"],
  ["Новый заказ", "🟡"],
  ["Новый чек на проверке", "🟡"],
  ["Покупатель изменил заказ", "🟡"],
  ["Покупатель просит другое время", "🟡"],
  ["Заказ №7 ждёт принятия", "🟡"],
  ["Чек по заказу №7 ждёт проверки", "🟡"],
  ["Заказ получен", "✅"],
  ["Выдан · Анна", "✅"],
  ["Магазин отменил заказ", "❌"],
  ["Вы отменили заказ", "❌"],
  ["Покупатель отменил заказ", "❌"],
  ["Отменён · Иван", "❌"],
  ["1 новое сообщение", "💬"],
  ["2 новых сообщения", "💬"],
  ["5 новых сообщений", "💬"],
  ["Принят · Анна", ""],
  ["Собран · Анна", ""],
  ["Передан курьеру · Анна", ""],
  ["Оплата подтверждена · Иван", ""],
  ["Возврат отмечен · Иван", ""],
  ["Изменён · Анна", ""],
  ["Курьер в пути", ""],
  ["Вернули 10 ₽", ""],
])("А-08: %s — %s", (text, icon) => {
  expect(telegramEvent(text)).toBe(icon ? `${icon} ${text}` : text);
  expect(telegramEvent(telegramEvent(text))).toBe(telegramEvent(text));
});
it.each([
  ["order.accept", "Принят"],
  ["order.markReady", "Собран"],
  ["order.handOver", "Передан курьеру"],
  ["order.markPickedUp", "Выдан"],
  ["order.complete", "Выдан"],
  ["order.confirmPayment", "Оплата подтверждена"],
  ["order.markRefundReturned", "Возврат отмечен"],
  ["order.cancel", "Отменён"],
  ["time.confirmed", "Изменён"],
])("А-06: фактическая операция %s", (kind, text) => expect(colleagueEvent(kind, "Анна")).toBe(`${text} · Анна`));
it("А-02/03/06/09/10: платёжная проекция, поздняя оплата завершённого заказа; Telegram значок не попадает в toast", async () => {
  const f = await notificationFixture();
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const now = Date.now();
    storage.sql.exec("UPDATE orders SET status='completed',payment_status='confirmed' WHERE number=?", f.number);
    buyerNotice(storage, f.number, "projection", "order.confirmPayment", now);
    const event = storage.sql.exec<Notice>("SELECT * FROM workday_notice WHERE id='projection'").one();
    const context = {
      shop: "fixture",
      name: "Магазин",
      sellerUrl: new URL("https://demo.korzina.app/seller?store=fixture&shop=fixture"),
      buyerUrl: new URL("https://demo.korzina.app/?shop=fixture"),
      reviews: false,
    };
    const accountant = orderCard(
      storage,
      context,
      { ...event, recipient: null, actor: "colleague" },
      "1",
      "bot",
      ["payments"],
      now,
      "Анна",
    );
    expect(accountant?.text).toContain("Оплата подтверждена · Анна");
    expect(accountant?.text).toContain("Оплата подтверждена");
    expect(accountant?.text).not.toMatch(/Чек на проверке|Выдан|Самовывоз|Lợi/u);
    expect(accountant?.reply_markup.inline_keyboard).toMatchObject([[{ text: "Открыть" }]]);
    const row = rowFor(storage, f.number);
    if (!row) throw new Error("fixture");
    const completion = { ...event, kind: "order.complete" };
    expect(buyerEvent(storage, completion, row, now)?.title).toBe("Заказ получен");
    expect(orderCard(storage, context, completion, "1", "bot", [], now)?.text).toContain("✅ Заказ получен");
  });
});
