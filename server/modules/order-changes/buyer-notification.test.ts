import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll, expect, it, vi } from "vitest";
import { getAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { botFixtureKey, setShopBot } from "../../testing/shop-bot";
import { catalogSql, catalogStub } from "../catalog/testing";
import { sendWorkdayNotifications } from "../seller-orders/workday-notifications";
import { buyerCompositionFixture, milk } from "./buyer.testing";

beforeAll(setupPlatform);
it("ДО-08: очередь15.3 — тема новых заказов, один получатель, деньги по праву; отзыв/off/сбой не откатывают состав", async () => {
  const order = await buyerCompositionFixture();
  const shop = "korzina-demo-lavka";
  const bot = await setShopBot(env.PLATFORM, shop, "93153");
  const picker = await sellerFixture(shop, "employee", ["orders", "assembly"]);
  await env.PLATFORM.batch([
    env.PLATFORM.prepare("UPDATE seller_sessions SET shop_id=? WHERE account_id IN (?,?)").bind(
      shop,
      order.seller.accountId,
      picker.accountId,
    ),
    env.PLATFORM.prepare("UPDATE accounts SET telegram_id='99153' WHERE id=?").bind(order.seller.accountId),
    env.PLATFORM.prepare("UPDATE accounts SET telegram_id='99154' WHERE id=?").bind(picker.accountId),
  ]);
  const input = { expectedVersion: 0, edits: [{ kind: "quantity" as const, lineId: milk.variantId, quantity: 3 }] };
  const quote = await order.preview(input);
  expect((await order.save({ ...input, quote: quote.quote })).status).toBe(200);
  const spy = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json({ ok: true, result: { message_id: 1 } }));
  vi.stubGlobal("fetch", spy);
  try {
    await runInDurableObject(catalogStub(), async (_instance, { storage }) => {
      await sendWorkdayNotifications(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop, Date.now());
      await sendWorkdayNotifications(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop, Date.now());
    });
    expect(spy).toHaveBeenCalledTimes(2);
    const messages = spy.mock.calls.map(([, options]) => JSON.parse(String(options?.body)));
    expect(messages.find((message) => message.chat_id === "99153").text).toContain("К доплате");
    const noMoney = messages.find((message) => message.chat_id === "99154");
    expect(noMoney.text).toContain("Покупатель изменил заказ");
    expect(noMoney.text).not.toContain("К доплате");
    expect(noMoney.text).not.toContain("₽");
    expect(noMoney.reply_markup.inline_keyboard[0][0].text).toBe("Открыть");
    const response = await getAuth(`/api/seller/orders/${order.number}?store=lavka`, picker.headers);
    expect(response.status, await response.clone().text()).toBe(200);
    const pickerOrder = await response.json<{ composition: { totals: object }; events: { details: string }[] }>();
    expect(pickerOrder.composition.totals).not.toHaveProperty("paidMinor");
    expect(pickerOrder.events.some((event) => event.details?.includes('"paidMinor"'))).toBe(false);
    const second = { expectedVersion: 1, edits: [{ ...input.edits[0], quantity: 4 }] };
    const next = await order.preview(second);
    expect((await order.save({ ...second, quote: next.quote })).status).toBe(200);
    await env.PLATFORM.batch([
      env.PLATFORM.prepare("UPDATE memberships SET revoked_at=? WHERE account_id=? AND shop_id=?").bind(
        Date.now(),
        picker.accountId,
        shop,
      ),
      env.PLATFORM.prepare(
        "INSERT INTO staff_role_notifications(shop_id,role,topic,enabled) VALUES(?,'owner','newOrders',0)",
      ).bind(shop),
    ]);
    await runInDurableObject(catalogStub(), async (_instance, { storage }) =>
      sendWorkdayNotifications(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop, Date.now()),
    );
    expect(spy).toHaveBeenCalledTimes(2);
    expect((await order.view()).version).toBe(2);
    expect(
      await catalogSql(
        "SELECT COUNT(*) AS n FROM workday_notice_delivery WHERE event IN (SELECT id FROM workday_notice WHERE order_number=?)",
        order.number,
      ),
    ).toEqual([{ n: 2 }]);
  } finally {
    vi.unstubAllGlobals();
  }
  expect(bot.id).toBe("93153");
});
