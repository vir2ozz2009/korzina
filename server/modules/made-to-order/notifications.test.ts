import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { connectStaffChat } from "../../platform/team/bot";
import { postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { botFixtureKey, setShopBot } from "../../testing/shop-bot";
import { catalogSql, catalogStub } from "../catalog/testing";
import { sendProductMessages } from "./notifications";
import { applicationBuyer, applicationFixture, applicationProduct, shop } from "./testing";

beforeAll(setupPlatform);
beforeEach(async () => {
  await catalogSql("DELETE FROM product_messages_outbox");
  await setShopBot(env.PLATFORM, shop, "93110");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const dispatch = () =>
  runInDurableObject(catalogStub(), async (_instance, { storage }) =>
    sendProductMessages(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop),
  );
async function restockFixture() {
  const product = await applicationProduct(false),
    buyer = await applicationBuyer();
  await catalogSql("INSERT INTO notification_channels(bot,customer,available) VALUES('93110',?,1)", buyer.subject);
  expect(
    (
      await postAuth(
        "/api/restock?shop=lavka",
        { variantId: product.variant, wave: 0, expectedRevision: 0, selected: true },
        buyer.headers,
      )
    ).status,
  ).toBe(200);
  await catalogSql("UPDATE variants SET stock=2 WHERE id=?", product.variant);
  return { product, buyer };
}
it("А-13/14: одна доставка текущим ботом, ссылка на магазин/товар/фасовку", async () => {
  const f = await restockFixture();
  const send = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json({ ok: true, result: { message_id: 81 } }));
  vi.stubGlobal("fetch", send);
  await dispatch();
  await dispatch();
  expect(send).toHaveBeenCalledTimes(1);
  const data = JSON.parse(String(send.mock.calls[0]?.[1]?.body));
  expect(data.text).toBe("Демо-магазин\nПривезли: Блинный торт\n1 кг");
  const url = new URL(data.reply_markup.inline_keyboard[0][0].web_app.url);
  expect(url.searchParams.get("product")).toBe(f.product.id);
  expect(url.searchParams.get("variant")).toBe(f.product.variant);
  expect(
    (await catalogSql("SELECT outcome FROM product_messages_outbox WHERE recipient=?", f.buyer.subject))[0]?.outcome,
  ).toBe("sent");
});
it("А-14: unknown не повторяется; повторное отсутствие и смена бота не дают устаревшее сообщение", async () => {
  await restockFixture();
  const send = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Network failed"));
  vi.stubGlobal("fetch", send);
  await dispatch();
  await dispatch();
  expect(send).toHaveBeenCalledTimes(1);
  expect((await catalogSql("SELECT outcome FROM product_messages_outbox"))[0]?.outcome).toBe("unknown");
  const f = await restockFixture();
  await catalogSql("UPDATE variants SET stock=0 WHERE id=?", f.product.variant);
  await dispatch();
  expect(send).toHaveBeenCalledTimes(1);
  expect(
    (await catalogSql("SELECT outcome FROM product_messages_outbox WHERE recipient=?", f.buyer.subject))[0]?.outcome,
  ).toBe("superseded");
  const next = await restockFixture();
  await setShopBot(env.PLATFORM, shop, "93111");
  await dispatch();
  expect(send).toHaveBeenCalledTimes(1);
  expect(
    (await catalogSql("SELECT outcome FROM product_messages_outbox WHERE recipient=?", next.buyer.subject))[0]?.outcome,
  ).toBe("failed");
});
it("А-02/10: новая заявка уведомляет только адресатов сообщений с chat, без номера заказа", async () => {
  const owner = await sellerFixture(shop);
  await env.PLATFORM.prepare("UPDATE accounts SET telegram_id='990000333' WHERE id=?").bind(owner.accountId).run();
  await connectStaffChat(env.PLATFORM, shop, "93110", "990000333");
  const f = await applicationFixture();
  const send = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json({ ok: true, result: { message_id: 82 } }));
  vi.stubGlobal("fetch", send);
  await dispatch();
  await dispatch();
  await dispatch();
  expect(send).toHaveBeenCalledTimes(1);
  const data = JSON.parse(String(send.mock.calls[0]?.[1]?.body));
  expect(data.chat_id).toBe("990000333");
  expect(data.text).toBe("Демо-магазин\n💬 Новая заявка: Блинный торт\nНужен торт с ягодами, 2 кг");
  expect(data.text).not.toContain("№");
  expect(data.reply_markup.inline_keyboard[0][0].url).toBeUndefined();
  expect(new URL(data.reply_markup.inline_keyboard[0][0].web_app.url).searchParams.get("destination")).toBe("seller");
  expect(new URL(data.reply_markup.inline_keyboard[0][0].web_app.url).searchParams.get("application")).toBe(f.id);
});

it("D-MTO-L1-01: предложение покупателю открывает ту же заявку в Mini App", async () => {
  const f = await applicationFixture();
  await catalogSql("INSERT INTO notification_channels(bot,customer,available) VALUES('93110',?,1)", f.buyer.subject);
  expect((await f.offer()).status).toBe(200);
  const send = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json({ ok: true, result: { message_id: 83 } }));
  vi.stubGlobal("fetch", send);
  await dispatch();
  const data = send.mock.calls
    .map((call) => JSON.parse(String(call[1]?.body)))
    .find((body) => body.text.includes("\nПредложение цены"));
  expect(data?.chat_id).toBe(f.buyer.subject.slice("telegram:".length));
  const button = data.reply_markup.inline_keyboard[0][0];
  expect(button.url).toBeUndefined();
  const url = new URL(button.web_app.url);
  expect(url.searchParams.get("application")).toBe(f.id);
  expect(url.searchParams.has("destination")).toBe(false);
});

it("NOTIFY-MIN А-05: реплика, фото, закрытие, отмена и оформление имеют точное событие без дубля", async () => {
  const f = await applicationFixture();
  await catalogSql("DELETE FROM product_messages_outbox");
  await catalogSql("INSERT INTO notification_channels(bot,customer,available) VALUES('93110',?,1)", f.buyer.subject);
  const calls: { text: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      calls.push(JSON.parse(String(init?.body)));
      return Response.json({ ok: true, result: { message_id: calls.length } });
    }),
  );
  const { applicationEvent } = await import("./events");
  const cases = [
    ["message", "а".repeat(201), `💬 Сообщение по заявке: Блинный торт\n${"а".repeat(200)}…`],
    ["message", "", "💬 Сообщение по заявке: Блинный торт\nФото"],
    ["message", "Подпись", "💬 Сообщение по заявке: Блинный торт\nПодпись"],
    ["closed", "", "Заявка закрыта: Блинный торт"],
    ["ordered", "", "Оформлен заказ №42"],
  ] as const;
  for (const [kind, text, expected] of cases) {
    await runInDurableObject(catalogStub(), (_, { storage }) =>
      applicationEvent(
        storage,
        f.id,
        { side: kind === "ordered" ? "system" : "seller", id: f.seller.accountId },
        kind,
        { text, order: 42 },
      ),
    );
    await dispatch();
    expect(calls.at(-1)?.text).toBe(`Демо-магазин\n${expected}`);
  }
  expect(calls).toHaveLength(cases.length);
  // A buyer closing the application is distinct from a seller closing it.
  await runInDurableObject(catalogStub(), (_, { storage }) =>
    applicationEvent(storage, f.id, { side: "buyer", id: f.buyer.subject }, "closed", {}),
  );
  const [queued] = await catalogSql(
    "SELECT details FROM product_messages_outbox WHERE recipient='*' ORDER BY created_at DESC LIMIT 1",
  );
  expect(JSON.parse(String(queued?.details))).toMatchObject({ event: "closed", seller: 1 });
});
