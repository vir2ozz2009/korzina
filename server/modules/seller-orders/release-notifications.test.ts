import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { notificationOrigin, storefrontUrl } from "../../platform/storefront-url";
import { placeFixtureOrder, proof } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, catalogStub } from "../catalog/testing";
import { telegramMessage } from "./notifications";

beforeAll(setupPlatform);
it("stable seller notification opens the stable platform redirect", async () => {
  const shop = "korzina-demo-lavka";
  const owner = "telegram:990000033";
  const number = await placeFixtureOrder(owner, await proof(owner, "attached"));
  await runInDurableObject(catalogStub(), (_instance, { storage }) => {
    const message = telegramMessage(
      storage,
      notificationOrigin("production"),
      shop,
      { kind: "new", order_number: number, recipient: "990000001", amount: 49000, currency: "VND" },
      Date.now(),
    );
    expect(message.reply_markup?.inline_keyboard.flat().find((button) => button.text === "Открыть")?.web_app?.url).toBe(
      `https://console.korzina.app/api/platform/storefront/${shop}?destination=seller&order=${number}`,
    );
  });
});

it.each([
  ["", "", "Сегодня, 2 декабря"],
  ["   ", "", "Сегодня, 2 декабря"],
  ["", "Europe/Moscow", "Завтра, 2 декабря"],
  [null, null, "Сегодня, 2 декабря"],
  ["America/Los_Angeles", "Asia/Ho_Chi_Minh", "Завтра, 2 декабря"],
])("PF-D-D01: dated order with schedule zone %j and legacy zone %j", async (scheduleZone, adminZone, day) => {
  const number = await placeFixtureOrder("fixture-buyer", await proof("fixture-buyer", "attached"));
  await runInDurableObject(catalogStub(), (_instance, { storage }) => {
    for (const [key, timeZone] of [
      ["receiving_schedule", scheduleZone],
      ["admin_settings", adminZone],
    ])
      storage.sql.exec("INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)", key, JSON.stringify({ timeZone }));
    storage.sql.exec(
      "UPDATE orders SET snapshot=json_set(snapshot,'$.time',json(?)) WHERE number=?",
      JSON.stringify({ date: "2026-12-02", slotId: "15:00-17:00" }),
      number,
    );
    const message = telegramMessage(
      storage,
      notificationOrigin("production"),
      "fixture-shop",
      {
        kind: "new",
        order_number: number,
        recipient: "990000001",
        amount: 10000,
        currency: "RUB",
      },
      Date.parse("2026-12-01T18:30:00Z"),
    );
    expect(message.text).toContain(`${day} · 15:00–17:00 · Самовывоз`);
    expect(message.text).toContain(`Заказ №${number}`);
    expect(message.text).toContain("Новый заказ");
    // Reading legacy settings must not rewrite shop data.
    expect(
      storage.sql.exec<{ value: string }>("SELECT value FROM settings WHERE key='receiving_schedule'").one().value,
    ).toBe(JSON.stringify({ timeZone: scheduleZone }));
  });
});

it("§13.1: кнопка в Telegram открывает свой заказ в нужном магазине", async () => {
  const shop = "korzina-demo-lavka";
  const number = await placeFixtureOrder("telegram:990000033", await proof("telegram:990000033", "attached"));
  await catalogSql("UPDATE orders SET payment_status='confirmed' WHERE number=?", number);
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    for (const appEnv of ["preview", "production"] as const) {
      const origin = "https://preview.example.com",
        storefront = storefrontUrl(origin, appEnv, "test2");
      const message = telegramMessage(
        storage,
        origin,
        shop,
        { kind: "paid", order_number: number, recipient: "990000033", amount: 0, currency: "VND" },
        0,
        storefront,
      );
      expect(message.reply_markup).toEqual({
        inline_keyboard: [
          [
            {
              text: "Открыть заказ",
              web_app: {
                url:
                  appEnv === "preview"
                    ? `${origin}/orders/${number}?shop=test2`
                    : `https://test2.korzina.app/orders/${number}`,
              },
            },
          ],
        ],
      });
    }
  });
});
