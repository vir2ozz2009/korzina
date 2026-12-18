import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { app } from "../../index";
import { botWebhookSecret } from "../../platform/admin/shop-bot";
import { setupPlatform } from "../../testing/platform";
import { botFixtureKey, setShopBot } from "../../testing/shop-bot";
import { catalogStub } from "../catalog/testing";
import { buyer } from "../favorite-product/testing";
import { processRegularDue, regularMessage } from "./reminders";
import { subscription } from "./service";
import { add, clock, get, post, purchase, select, setup, shop, state, zone } from "./testing";

beforeAll(setupPlatform);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("D-15.1-02/T11: старый callback через webhook выключает новый цикл дважды без входа, сохраняя скидку и метки", async () => {
  vi.useFakeTimers({ now: new Date("2026-12-10T03:00:00Z"), toFake: ["Date"] });
  const telegram = 15120;
  const f = await setup(telegram);
  await add(f.headers);
  await select(f.headers);
  const first = await purchase(f.headers);
  await clock(f.subject, "2026-12-03T02:00:00Z");
  const data = await runInDurableObject(catalogStub(), (_instance, { storage }) => {
    const now = Date.parse("2026-12-10T03:00:00Z");
    processRegularDue(storage, zone, true, true, now);
    const row = subscription(storage, f.subject);
    if (!row) throw new Error("Missing preference");
    const message = regularMessage(
      storage,
      {
        recipient: String(telegram),
        order_number: first.order.number,
      },
      zone,
      new URL("https://demo.korzina.app/?shop=lavka"),
      now,
    );
    const button = message.reply_markup.inline_keyboard[1][0];
    if (!("callback_data" in button)) throw new Error("Missing callback button");
    return button.callback_data;
  });
  expect((await post("regular-orders/disable", {}, f.headers)).status).toBe(200);
  await add(f.headers);
  await select(f.headers, 14);
  const second = await purchase(f.headers);
  await clock(f.subject, "2026-11-20T02:00:00Z");
  await runInDurableObject(catalogStub(), (_instance, { storage }) => {
    processRegularDue(storage, zone, true, true, Date.parse("2026-12-04T03:00:00Z"));
  });
  const before = await state(f.headers);
  expect(before).toMatchObject({ enabled: true, period: 14, offer: { rateBps: 500 } });
  const other = await buyer(telegram + 1);
  await add(other);
  await select(other);
  await purchase(other);
  const otherBefore = await state(other);
  await setShopBot(env.PLATFORM, "korzina-demo-test2", "91235");

  const send = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ ok: true, result: true }));
  vi.stubGlobal("fetch", send);
  async function callback({
    channel = shop,
    bot = "91234",
    from = telegram,
    chat = from,
    secret,
    callbackData = data,
  }: {
    channel?: string;
    bot?: string;
    from?: number;
    chat?: number;
    secret?: string;
    callbackData?: string;
  } = {}) {
    return app.fetch(
      new Request(`https://demo.korzina.app/api/platform/shop-telegram/${channel}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Telegram-Bot-Api-Secret-Token": secret ?? (await botWebhookSecret(botFixtureKey, channel, bot)),
        },
        body: JSON.stringify({
          callback_query: {
            id: "old-message-query",
            data: callbackData,
            from: { id: from },
            message: { chat: { id: chat, type: "private" } },
          },
        }),
      }),
      { ...env, ENCRYPTION_KEY: botFixtureKey },
    );
  }
  expect((await callback({ secret: "0".repeat(64) })).status).toBe(403);
  expect((await callback({ chat: telegram + 1 })).status).toBe(200);
  expect(send).toHaveBeenCalledOnce();
  expect(String(send.mock.calls[0]?.[0])).toContain("answerCallbackQuery");
  for (const invalid of [
    { from: telegram + 1 },
    { callbackData: `regular_off:${crypto.randomUUID()}` },
    { channel: "korzina-demo-test2", bot: "91235" },
  ]) {
    expect((await callback(invalid)).status).toBe(200);
    expect(JSON.parse(String(send.mock.calls.at(-1)?.[1]?.body))).toMatchObject({ text: "Нет доступа" });
  }
  expect(await state(f.headers)).toEqual(before);
  send.mockClear();

  for (let press = 0; press < 2; press++) {
    const response = await callback();
    expect(response.status).toBe(200);
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(send.mock.calls[press]?.[0]).toBe(
      "https://api.telegram.org/bot91234:synthetic-shop-bot-fixture/answerCallbackQuery",
    );
    expect(JSON.parse(String(send.mock.calls[press]?.[1]?.body))).toEqual({
      callback_query_id: "old-message-query",
      text: "Напоминания отключены",
    });
    expect(await state(f.headers)).toMatchObject({ enabled: false, version: before.version + 1, offer: before.offer });
  }
  expect(send).toHaveBeenCalledTimes(2);
  expect(await state(other)).toEqual(otherBefore);
  for (const number of [first.order.number, second.order.number])
    expect(await (await get(`orders/${number}`, f.headers)).json()).toMatchObject({ regular: true });
  await runInDurableObject(catalogStub(), (_instance, { storage }) => {
    expect(subscription(storage, f.subject)?.due_at).toBeNull();
    expect(
      storage.sql
        .exec("SELECT 1 FROM order_notification_outbox WHERE kind='regular' AND recipient=?", String(telegram))
        .toArray(),
    ).toEqual([]);
  });
});
