import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { connectStaffChat } from "../../platform/team/bot";
import { postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, catalogStub } from "../catalog/testing";
import {
  buyerNotice,
  notificationFixture,
  notificationSecrets,
  notificationShop,
  telegramBuyer,
  telegramMock,
} from "./notification.testing";
import { sendWorkdayNotifications } from "./workday-notifications";

beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("D17A-L01: покупатель-продавец получает сервисные обновления, без доставки сотрудника о своём действии", async () => {
  const { number, bot, customer } = await notificationFixture(),
    seller = await sellerFixture(notificationShop),
    mock = telegramMock();
  await env.PLATFORM.prepare("UPDATE accounts SET telegram_id=? WHERE id=?")
    .bind(telegramBuyer, seller.accountId)
    .run();
  await env.PLATFORM.prepare("UPDATE seller_sessions SET shop_id=? WHERE account_id=?")
    .bind(notificationShop, seller.accountId)
    .run();
  await connectStaffChat(env.PLATFORM, notificationShop, bot.id, telegramBuyer);
  await catalogSql("UPDATE orders SET payment_status='unpaid' WHERE number=?", number);
  await catalogSql("UPDATE review_state SET enabled=1 WHERE id=1");
  await catalogSql("INSERT INTO promo_preferences(customer,enabled) VALUES(?,0)", customer);
  const flush = () =>
    runInDurableObject(catalogStub(), async (_, { storage }) => {
      await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, Date.now());
    });
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    buyerNotice(storage, number, "first", "new", Date.now());
  });
  await flush();
  const transition = async (input: Record<string, unknown>, expectedRevision: number) => {
    const response = await postAuth(
      `/api/seller/orders/${number}/transition?store=lavka`,
      { ...input, expectedRevision },
      seller.headers,
    );
    expect(response.status).toBe(200);
    await flush();
  };
  await transition({ action: "accept" }, 0);
  expect(mock.requests.at(-1)).toMatchObject({
    method: "editMessageText",
    body: { message_id: 1, text: expect.stringContaining("Заказ принят") },
  });
  await transition({ action: "setAllPacked", packed: true }, 1);
  await transition({ action: "markReady" }, 2);
  await transition({ action: "markPickedUp", payment: { method: "debt" } }, 3);
  const final = mock.requests.findLast((r) => String(r.body.text).includes("Заказ получен"))?.body;
  expect(final?.text).toContain("Доплатите");
  expect(final?.text).not.toContain("Начислено");
  expect(final?.reply_markup).toMatchObject({
    inline_keyboard: [[{ text: "Повторить заказ" }, { text: "Оценить товары" }]],
  });
  expect(mock.requests.filter((r) => r.method === "sendMessage")).toHaveLength(3);
  expect(mock.requests.every((r) => r.body.chat_id === telegramBuyer)).toBe(true);
  await flush();
  expect(mock.requests).toHaveLength(6);
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    expect(
      storage.sql
        .exec(
          `SELECT DISTINCT d.outcome,d.reason FROM workday_notice_delivery d JOIN workday_notice e ON e.id=d.event
             WHERE e.order_number=? AND e.actor=? AND e.recipient IS NULL`,
          number,
          seller.accountId,
        )
        .toArray(),
    ).toEqual([{ outcome: "revoked", reason: "Собственное действие" }]);
    expect(storage.sql.exec("SELECT status,payment_status FROM orders WHERE number=?", number).one()).toEqual({
      status: "completed",
      payment_status: "unpaid",
    });
  });
});
