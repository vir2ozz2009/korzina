import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { connectStaffChat } from "../../platform/team/bot";
import { sellerFixture } from "../../testing/auth";
import { placeFixtureOrder, proof } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { botFixtureKey, setShopBot } from "../../testing/shop-bot";
import { catalogStub } from "../catalog/testing";
import { sendOrderNotifications } from "./notifications";

beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const warning = "Не удалось подтвердить доставку уведомления о заказе";

it.each([
  [403, "Forbidden: bot was blocked by the user", "Forbidden: bot was blocked by the user"],
  [400, "Bad Request: chat not found", "Bad Request: chat not found"],
  [400, "Bad Request: secret-token chat_id=990000033 buyer@example.com", "[redacted]"],
])("PF-D-D01: HTTP %i logs safe Telegram diagnostics without replay", async (status, description, safeDescription) => {
  const number = await placeFixtureOrder("telegram:990000033", await proof("telegram:990000033", "attached"));
  await setShopBot(env.PLATFORM, "korzina-demo-lavka", "93110");
  const fetchSpy = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json({ ok: false, error_code: status, description }, { status }));
  vi.stubGlobal("fetch", fetchSpy);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await runInDurableObject(catalogStub(), async (_instance, { storage }) => {
    const now = Date.now();
    storage.sql.exec("DELETE FROM workday_notice");
    storage.sql.exec(
      "UPDATE orders SET payment_status='confirmed',snapshot=json_set(snapshot,'$.telegramLinked',json('true')) WHERE number=?",
      number,
    );
    storage.sql.exec("DELETE FROM order_notification_outbox");
    storage.sql.exec(
      `INSERT INTO order_notification_outbox(event_key,kind,order_number,recipient,amount,currency,due_at)
      VALUES('diagnostic','paid',?,'990000033',10000,'RUB',?)`,
      number,
      now,
    );
    const secrets = { ...env, ENCRYPTION_KEY: botFixtureKey };
    await sendOrderNotifications(storage, secrets, now);
    expect(warn).toHaveBeenCalledExactlyOnceWith(warning, {
      errorClass: "TelegramRequestError",
      kind: "http",
      httpStatus: status,
      error_code: status,
      description: safeDescription,
    });
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(
      /secret-token|990000033|buyer@example.com|synthetic-shop-bot-fixture/,
    );
    await sendOrderNotifications(storage, secrets, now + 60_000);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(storage.sql.exec("SELECT * FROM order_notification_outbox").toArray()).toEqual([]);
  });
});

it("PF-D-D01: preparation failures log the error class without message or stack", async () => {
  const number = await placeFixtureOrder("telegram:990000033", await proof("telegram:990000033", "attached"));
  await setShopBot(env.PLATFORM, "korzina-demo-lavka", "93110");
  const fetchSpy = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchSpy);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await runInDurableObject(catalogStub(), async (_instance, { storage }) => {
    const now = Date.now();
    storage.sql.exec("DELETE FROM workday_notice");
    storage.sql.exec(
      "UPDATE orders SET payment_status='confirmed',snapshot=json_set(snapshot,'$.telegramLinked',json('true')) WHERE number=?",
      number,
    );
    storage.sql.exec("DELETE FROM order_notification_outbox");
    storage.sql.exec(
      `INSERT INTO order_notification_outbox(event_key,kind,order_number,recipient,amount,currency,due_at)
      VALUES('preparation','paid',?,'990000033',10000,'private-invalid-currency',?)`,
      number,
      now,
    );
    storage.sql.exec(
      "UPDATE orders SET snapshot=json_set(snapshot,'$.currency','private-invalid-currency') WHERE number=?",
      number,
    );
    await sendOrderNotifications(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, now);
    expect(warn).toHaveBeenCalledExactlyOnceWith(warning, { errorClass: "RangeError" });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(storage.sql.exec("SELECT * FROM order_notification_outbox").toArray()).toEqual([]);
  });
});

it("PF-D-D01: dated cash order with empty zones sends once through the alarm pipeline", async () => {
  const shop = "korzina-demo-lavka";
  const number = await placeFixtureOrder("telegram:990000033", await proof("telegram:990000033", "attached"));
  const bot = await setShopBot(env.PLATFORM, shop, "93110");
  const owner = await sellerFixture(shop);
  await env.PLATFORM.prepare("UPDATE accounts SET telegram_id='990000001' WHERE id=?").bind(owner.accountId).run();
  await connectStaffChat(env.PLATFORM, shop, bot.id, "990000001");
  const sent: Record<string, unknown>[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      sent.push(JSON.parse(String(init?.body)));
      return Response.json({ ok: true, result: { message_id: 1 } });
    }),
  );
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await runInDurableObject(catalogStub(), async (_instance, { storage }) => {
    const now = Date.parse("2026-12-01T09:07:25Z");
    storage.sql.exec("DELETE FROM workday_notice");
    storage.sql.exec("DELETE FROM workday_notice");
    storage.sql.exec(
      "UPDATE orders SET payment_status='confirmed',snapshot=json_set(snapshot,'$.telegramLinked',json('true')) WHERE number=?",
      number,
    );
    storage.sql.exec("DELETE FROM order_notification_outbox");
    storage.sql.exec("UPDATE settings SET value=? WHERE key='seller_notification_watermark'", number - 1);
    storage.sql.exec("INSERT INTO order_outbox(order_number,event,created_at) VALUES(?,'placed',?)", number, now);
    for (const key of ["receiving_schedule", "admin_settings"])
      storage.sql.exec("INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)", key, '{"timeZone":""}');
    storage.sql.exec(
      `UPDATE orders SET snapshot=json_set(snapshot,'$.time',json(?),'$.payment','cash','$.paymentStatus','unpaid') WHERE number=?`,
      JSON.stringify({ date: "2026-12-01", slotId: "15:00-17:00" }),
      number,
    );
    const before = storage.sql.exec<{ snapshot: string }>("SELECT snapshot FROM orders WHERE number=?", number).one();
    const secrets = { ...env, ENCRYPTION_KEY: botFixtureKey };
    await sendOrderNotifications(storage, secrets, now);
    await sendOrderNotifications(storage, secrets, now + 60_000);
    expect(sent).toHaveLength(2);
    expect(new Set(sent.map((message) => message.chat_id)).size).toBe(2);
    expect(sent[0]).toMatchObject({
      chat_id: "990000001",
      text: expect.stringContaining("Сегодня, 1 декабря · 15:00–17:00 · Самовывоз"),
    });
    expect(warn).not.toHaveBeenCalled();
    expect(storage.sql.exec("SELECT * FROM order_notification_outbox").toArray()).toEqual([]);
    expect(storage.sql.exec("SELECT snapshot FROM orders WHERE number=?", number).one()).toEqual(before);
    expect(
      storage.sql.exec<{ value: string }>("SELECT value FROM settings WHERE key='receiving_schedule'").one().value,
    ).toBe('{"timeZone":""}');
  });
});
