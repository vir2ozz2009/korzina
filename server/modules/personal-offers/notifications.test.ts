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
import { promoAvailability, promoDelivery, promoResult } from "./notification";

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

it("NOTIFY-MIN А-01: дата срока словами, год по текущему времени магазина, без изменения предложения", async () => {
  const { bot, customer } = await notificationFixture();
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    storage.sql.exec("DELETE FROM promo_preferences WHERE customer=?", customer);
    storage.sql.exec(
      "INSERT OR REPLACE INTO notification_channels(bot,customer,available) VALUES(?,?,1)",
      bot.id,
      customer,
    );
    const recipientId = storage.sql
      .exec<{ id: string }>("SELECT id FROM customer_refs WHERE subject=?", customer)
      .one().id;
    const offer = storage.transactionSync(() =>
      issuePersonalOffer(
        storage,
        {
          recipientId,
          goal: "next",
          kind: "automatic",
          discount: { type: "percent", value: 1000 },
          scope: { type: "all" },
          minimumMinor: 0,
          throughDate: "2030-12-31",
        },
        "actor",
        undefined,
        bot.id,
      ),
    );
    const event = storage.sql
      .exec<import("../seller-orders/notification-model").Notice>(
        "SELECT * FROM workday_notice WHERE id=?",
        `promo:${offer.id}`,
      )
      .one();
    const now = Date.parse("2029-12-31T18:30:00Z");
    const context = {
      shop: notificationShop,
      name: "Магазин",
      sellerUrl: new URL("https://demo.korzina.app/seller"),
      buyerUrl: new URL("https://demo.korzina.app"),
      reviews: false,
    };
    expect(promoDelivery(storage, { ...context, zone: "Asia/Ho_Chi_Minh" }, event, bot.id, now)?.text).toContain(
      "До 31 декабря\n",
    );
    expect(promoDelivery(storage, { ...context, zone: "Europe/Moscow" }, event, bot.id, now)?.text).toContain(
      "До 31 декабря 2030\n",
    );
    expect(
      storage.sql
        .exec("SELECT json_extract(terms,'$.throughDate') AS through FROM promo_offers WHERE id=?", offer.id)
        .one().through,
    ).toBe("2030-12-31");
  });
});
