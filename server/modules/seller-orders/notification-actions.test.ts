import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { connectStaffChat } from "../../platform/team/bot";
import { sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, catalogStub } from "../catalog/testing";
import { notificationFixture, notificationSecrets, notificationShop, telegramMock } from "./notification.testing";
import { expandNewOrders } from "./notifications";
import { sendWorkdayNotifications } from "./workday-notifications";

beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
async function member(telegram: string, role: "owner" | "employee", team: string, permissions: string[], bot: string) {
  const account = await sellerFixture(notificationShop, role, permissions);
  await env.PLATFORM.prepare("UPDATE accounts SET telegram_id=? WHERE id=?").bind(telegram, account.accountId).run();
  await env.PLATFORM.prepare("UPDATE memberships SET team_role=? WHERE shop_id=? AND account_id=?")
    .bind(team, notificationShop, account.accountId)
    .run();
  await env.PLATFORM.prepare("UPDATE seller_sessions SET shop_id=? WHERE account_id=?")
    .bind(notificationShop, account.accountId)
    .run();
  await connectStaffChat(env.PLATFORM, notificationShop, bot, telegram);
  return account;
}
it("ДО-01: первый чек объединяет аудитории без дубля и расширения прав бухгалтера", async () => {
  const { number, bot } = await notificationFixture(),
    mock = telegramMock();
  await member("990000001", "owner", "manager", [], bot.id);
  const accountant = await member("990000002", "employee", "accountant", ["payments"], bot.id);
  await member("990000003", "employee", "picker", ["orders", "assembly"], bot.id);
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const now = Date.now();
    storage.sql.exec("INSERT INTO order_outbox(order_number,event,created_at) VALUES(?,'placed',?)", number, now);
    storage.sql.exec("UPDATE settings SET value=? WHERE key='seller_notification_watermark'", number - 1);
    await expandNewOrders(storage, notificationSecrets(), notificationShop, now);
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    expect(mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(4);
    const messages = mock.requests.map((r) => r.body);
    expect(new Set(messages.map((m) => m.chat_id)).size).toBe(4);
    const accountantCard = messages.find((m) => m.chat_id === "990000002")!;
    expect(accountantCard.text).toContain("Чек на проверке");
    expect(accountantCard.text).not.toContain("45 Lê Lợi");
    expect(accountantCard.text).not.toContain("Томаты");
    const pickerCard = messages.find((m) => m.chat_id === "990000003")!;
    expect(pickerCard.text).not.toContain("49");
    expect(JSON.stringify(pickerCard)).not.toContain("Проверить чек");
  });
  const { getAuth } = await import("../../testing/auth");
  const payment = await getAuth(`/api/seller/orders/${number}?store=lavka`, accountant.headers);
  expect(payment.status).toBe(200);
  expect(await payment.json()).toMatchObject({
    paymentOnly: true,
    lines: [],
    phone: null,
    permissions: { assembly: false, chat: false },
  });
  expect((await getAuth("/api/seller/orders?store=lavka", accountant.headers)).status).toBe(403);
});
it("ДО-10: два callback принятия дают один переход; повтор и отзыв прав безопасны", async () => {
  const { number, bot } = await notificationFixture(),
    mock = telegramMock();
  await member("990000011", "owner", "manager", [], bot.id);
  const other = await member("990000012", "employee", "picker", ["orders"], bot.id);
  await catalogSql("UPDATE orders SET payment_status='unpaid' WHERE number=?", number);
  await runInDurableObject(catalogStub(), async (instance, { storage }) => {
    const now = Date.now();
    storage.sql.exec(
      "INSERT INTO workday_notice(id,kind,order_number,created_at,expires_at) VALUES('new','new',?,?,?)",
      number,
      now,
      now + 86400000,
    );
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, now);
    const tokenFor = (telegram: string) => {
      const body = mock.requests.find((r) => r.body.chat_id === telegram)!.body;
      return (
        (body.reply_markup as { inline_keyboard: { callback_data?: string }[][] }).inline_keyboard
          .flat()
          .find((b) => b.callback_data)!.callback_data as string
      ).slice(7);
    };
    const first = tokenFor("990000011"),
      second = tokenFor("990000012");
    expect(
      await instance.notificationTelegram({
        shopId: notificationShop,
        telegramId: "990000011",
        bot: bot.id,
        token: first,
      }),
    ).toBe("Заказ принят");
    expect(
      await instance.notificationTelegram({
        shopId: notificationShop,
        telegramId: "990000012",
        bot: bot.id,
        token: second,
      }),
    ).toBe("Заказ уже принят");
    expect(
      await instance.notificationTelegram({
        shopId: notificationShop,
        telegramId: "990000011",
        bot: bot.id,
        token: first,
      }),
    ).toBe("Заказ принят");
    expect(
      storage.sql
        .exec("SELECT COUNT(*) AS n FROM buyer_order_events WHERE order_number=? AND event='order.accept'", number)
        .one().n,
    ).toBe(1);
    await env.PLATFORM.prepare("UPDATE memberships SET revoked_at=? WHERE account_id=?")
      .bind(Date.now(), other.accountId)
      .run();
    expect(
      await instance.notificationTelegram({
        shopId: notificationShop,
        telegramId: "990000012",
        bot: bot.id,
        token: second,
      }),
    ).toBe("Недостаточно прав");
    expect(
      await instance.notificationTelegram({
        shopId: notificationShop,
        telegramId: "990000099",
        bot: bot.id,
        token: first,
      }),
    ).toBe("Недостаточно прав");
  });
});
