import { env } from "cloudflare:workers";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { botFixtureKey, setShopBot } from "../../testing/shop-bot";
import { connectStaffChat } from "./bot";
import { notificationProbe } from "./notification-probe";

beforeAll(setupPlatform);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("ДО-27: учебный probe привязан к владельцу/боту, ждёт >48 часов и сохраняет раздельные исходы без повтора send", async () => {
  const shop = "442f3b48-89e5-4309-b3f5-d21064cbd5e7";
  await env.PLATFORM.prepare(
    "INSERT INTO shops(id,slug,name,status,plan,created_at) VALUES(?,'training-131-23c817fd','Учебный магазин','active','base',0)",
  )
    .bind(shop)
    .run();
  const bot = await setShopBot(env.PLATFORM, shop, "9180417682");
  await env.PLATFORM.prepare("UPDATE shop_bots SET username='proverka_korzina_bot' WHERE shop_id=?").bind(shop).run();
  const actor = await sellerFixture(shop);
  await env.PLATFORM.prepare("UPDATE accounts SET telegram_id='990000077' WHERE id=?").bind(actor.accountId).run();
  await connectStaffChat(env.PLATFORM, shop, bot.id, "990000077");
  const now = Date.now(),
    calls: { method: string; body: { reply_markup?: { inline_keyboard: unknown[][] } } }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, init) => {
      const method = String(url).split("/").at(-1) ?? "";
      calls.push({ method, body: JSON.parse(String(init?.body)) });
      return Response.json({
        ok: true,
        result: method === "sendMessage" ? { message_id: calls.length, date: Math.floor(now / 1000) } : true,
      });
    }),
  );
  const secrets = { ...env, APP_ENV: "demo" as const, ENCRYPTION_KEY: botFixtureKey };
  const first = await notificationProbe(secrets, shop, actor.accountId, "create");
  expect(first).toMatchObject({ send: "sent", messageId: 1 });
  expect(calls[0].body.reply_markup?.inline_keyboard[0]).toHaveLength(2);
  await notificationProbe(secrets, shop, actor.accountId, "create");
  expect(calls).toHaveLength(1);
  await expect(notificationProbe(secrets, shop, actor.accountId, "check")).rejects.toMatchObject({
    code: "VALIDATION",
  });
  vi.useFakeTimers({ now: now + 48 * 3600000 + 2000, toFake: ["Date"] });
  expect(await notificationProbe(secrets, shop, actor.accountId, "check")).toMatchObject({
    quiet: "sent",
    newSend: "sent",
    newMessageId: 3,
    collapse: "sent",
  });
  expect(calls.map((c) => c.method)).toEqual(["sendMessage", "editMessageText", "sendMessage", "editMessageText"]);
  expect(calls[3].body.reply_markup?.inline_keyboard).toEqual([]);
  await notificationProbe(secrets, shop, actor.accountId, "check");
  expect(calls).toHaveLength(4);
  await expect(
    notificationProbe({ ...secrets, APP_ENV: "production" }, shop, actor.accountId, "create"),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
});
