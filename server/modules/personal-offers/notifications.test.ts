import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { PersonalOfferInput } from "../../../src/shared/contracts/personal-offer";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import {
  notificationFixture,
  notificationSecrets,
  notificationShop,
  telegramBuyer,
  telegramMock,
} from "../seller-orders/notification.testing";
import { saveAction } from "../seller-orders/notification-model";
import { sendWorkdayNotifications } from "../seller-orders/workday-notifications";
import { issuePersonalOffer } from "./issue";
import { promoAvailability, promoResult } from "./notification";

beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("ДО-22–24: default on, независимая выдача, проверенный отказ и отсутствие ретрорассылки", async () => {
  const { bot, customer } = await notificationFixture(),
    mock = telegramMock();
  await runInDurableObject(catalogStub(), async (instance, { storage }) => {
    const recipient = storage.sql
      .exec<{ id: string }>("SELECT id FROM customer_refs WHERE subject=?", customer)
      .one().id;
    const input: PersonalOfferInput = {
      recipientId: recipient,
      goal: "next",
      kind: "automatic",
      discount: { type: "percent", value: 1000 },
      scope: { type: "all" },
      minimumMinor: 0,
      throughDate: null,
    };
    storage.sql.exec("INSERT INTO notification_channels(bot,customer,available) VALUES(?,?,1)", bot.id, customer);
    expect(promoAvailability(storage, customer, bot.id)).toBeUndefined();
    const first = storage.transactionSync(() => issuePersonalOffer(storage, input, "actor", undefined, bot.id));
    expect(first.notification).toBe("Ожидает отправки");
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, Date.now());
    expect(promoResult(storage, first.id)).toBe("Отправлено");
    expect(mock.requests).toHaveLength(1);
    expect(JSON.stringify(mock.requests)).toContain("Не присылать скидки");
    const second = storage.transactionSync(() => issuePersonalOffer(storage, input, "actor", undefined, bot.id));
    const token = saveAction(storage, bot.id, telegramBuyer, "buyer", "promoOff", first.id, 0, {}, Date.now()).slice(7);
    expect(
      await instance.notificationTelegram({ shopId: notificationShop, telegramId: "990000099", bot: bot.id, token }),
    ).toBe("Недостаточно прав");
    expect(
      await instance.notificationTelegram({ shopId: notificationShop, telegramId: telegramBuyer, bot: bot.id, token }),
    ).toContain("Больше не будем");
    expect(
      await instance.notificationTelegram({ shopId: notificationShop, telegramId: telegramBuyer, bot: bot.id, token }),
    ).toContain("Больше не будем");
    await sendWorkdayNotifications(storage, notificationSecrets(), notificationShop, Date.now());
    expect(mock.requests).toHaveLength(1);
    expect(promoResult(storage, second.id)).toBe("Не отправлено: покупатель отказался от скидок");
    const third = storage.transactionSync(() =>
      issuePersonalOffer(storage, { ...input, notifyTelegram: false }, "actor", undefined, bot.id),
    );
    expect(third.notification).toBe("Уведомление не запрошено");
    expect(storage.sql.exec("SELECT COUNT(*) AS n FROM personal_offer_links WHERE customer=?", customer).one().n).toBe(
      3,
    );
    expect(promoAvailability(storage, customer, bot.id)).toBe("покупатель отказался от скидок");
    expect(storage.sql.exec("SELECT COUNT(*) AS n FROM workday_notice WHERE kind='promo'").one().n).toBe(2);
  });
});
