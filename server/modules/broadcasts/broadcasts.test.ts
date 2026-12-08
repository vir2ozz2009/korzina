import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { type BroadcastInput, type BroadcastState, broadcastInput } from "../../../src/shared/contracts/broadcasts";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { botFixtureKey, setShopBot } from "../../testing/shop-bot";
import { catalogSql, catalogStub, resetCatalog } from "../catalog/testing";
import { dispatchBroadcasts } from "./dispatch";
import { broadcastHistory, requestBroadcastDeletion } from "./service";

const shop = "korzina-demo-lavka";
const input: BroadcastInput = {
  title: "Новинки 🍅",
  text: "Загляните в магазин https://example.com",
  photoId: null,
  productId: null,
};
const path = (suffix = "", store = "lavka") => `/api/seller/broadcasts${suffix}?store=${store}`;
let owner: Awaited<ReturnType<typeof sellerFixture>>;
let bot: Awaited<ReturnType<typeof setShopBot>>;
const start = (body = input, key = crypto.randomUUID(), headers = owner.headers) =>
  postAuth(path(), body, { ...headers, "Idempotency-Key": key });
async function started(body = input, key = crypto.randomUUID()) {
  const response = await start(body, key);
  expect(response.status, await response.clone().text()).toBe(200);
  return response.json<{ id: string }>();
}
async function history() {
  const response = await getAuth(path(), owner.headers);
  expect(response.status).toBe(200);
  return response.json<BroadcastState>();
}
function mockTelegram(outcomes: ("sent" | "blocked" | "unknown" | "retry" | "deleted" | "missing")[]) {
  const requests: { url: string; body: Record<string, unknown> }[] = [];
  const mock = vi.fn<typeof fetch>().mockImplementation(async (url, options) => {
    requests.push({ url: String(url), body: JSON.parse(String(options?.body)) });
    const outcome = outcomes.shift() ?? "sent";
    if (outcome === "unknown") throw new TypeError("Connection closed");
    if (outcome === "blocked")
      return Response.json({ ok: false, description: "Forbidden: bot was blocked by the user" }, { status: 403 });
    if (outcome === "retry") return Response.json({ ok: false, parameters: { retry_after: 120 } }, { status: 429 });
    if (outcome === "missing")
      return Response.json({ ok: false, description: "Bad Request: message to delete not found" }, { status: 400 });
    return Response.json({
      ok: true,
      result: outcome === "deleted" ? true : { message_id: requests.length, date: Math.floor(Date.now() / 1000) },
    });
  });
  vi.stubGlobal("fetch", mock);
  return { requests, mock };
}
beforeAll(async () => {
  await setupPlatform();
  owner = await sellerFixture(shop);
});
beforeEach(async () => {
  await resetCatalog();
  await catalogSql("DELETE FROM broadcast_receipts");
  await catalogSql("DELETE FROM broadcasts");
  await catalogSql("DELETE FROM workday_notice");
  await catalogSql("DELETE FROM notification_channels");
  bot = await setShopBot(env.PLATFORM, shop, "93110");
  for (const chat of ["990000031", "990000032", "990000033", "990000034"])
    await catalogSql(
      "INSERT INTO notification_channels(bot,customer,available) VALUES(?,?,1)",
      bot.id,
      `telegram:${chat}`,
    );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("ДО-01: publish, чужой магазин и отзыв прав проверяются до повторного результата", async () => {
  expect((await getAuth(path())).status).toBe(401);
  const denied = await sellerFixture(shop, "employee", []);
  expect((await start(input, crypto.randomUUID(), denied.headers)).status).toBe(403);
  expect((await getAuth(path("", "test2"), owner.headers)).status).toBe(403);
  const publisher = await sellerFixture(shop, "employee", ["publish"]);
  const key = crypto.randomUUID();
  expect((await start(input, key, publisher.headers)).status).toBe(200);
  await env.PLATFORM.prepare("UPDATE memberships SET revoked_at=? WHERE account_id=?")
    .bind(Date.now(), publisher.accountId)
    .run();
  expect((await start(input, key, publisher.headers)).status).toBe(403);
});
it("ДО-02/06: единый предел UTF-16, пустые поля, видимость и нулевой остаток", async () => {
  for (const body of [
    { ...input, text: "  \n" },
    { ...input, text: "а".repeat(1025) },
    { ...input, productId: "foreign" },
  ])
    expect((await start(body)).status).toBe(400);
  expect(broadcastInput.safeParse({ ...input, title: "🍅", text: "а".repeat(1020) }).success).toBe(true);
  expect(broadcastInput.safeParse({ ...input, title: "🍅", text: "а".repeat(1021) }).success).toBe(false);
  await catalogSql("UPDATE variants SET stock=0 WHERE product_id='product-01'");
  const products = await (await getAuth(path("/products") + "&id=product-01", owner.headers)).json<{
    products: { detail: string }[];
  }>();
  expect(products.products[0].detail).toContain("Нет в наличии");
  await started({ ...input, productId: "product-01" });
});
it("ДО-04: N фиксируется без предпочтений скидок; атомарный старт и повтор без дубля", async () => {
  await catalogSql("INSERT OR REPLACE INTO promo_preferences(customer,enabled) VALUES('telegram:990000031',0)");
  await catalogSql(
    "INSERT INTO notification_channels(bot,customer,available) VALUES(?,'guest:excluded',1),(?,'telegram:990000099',0)",
    bot.id,
    bot.id,
  );
  const key = crypto.randomUUID(),
    first = await started(input, key);
  expect(await started(input, key)).toEqual(first);
  expect((await start({ ...input, text: "Другой текст" }, key)).status).toBe(409);
  expect((await start()).status).toBe(409);
  await catalogSql(
    "INSERT INTO notification_channels(bot,customer,available) VALUES(?,'telegram:990000098',1)",
    bot.id,
  );
  expect((await history()).rows[0]).toMatchObject({ total: 4, delivered: 0, active: true, deletable: false });
  await runInDurableObject(catalogStub(), (_, { storage }) =>
    expect(storage.sql.exec("SELECT * FROM workday_notice_delivery WHERE event=?", first.id).toArray()).toHaveLength(4),
  );
});
it("ДО-04/06: частичная доставка, unknown не повторяется, поздняя смена бота/товара не влияет", async () => {
  const { id } = await started({ ...input, productId: "product-01" });
  await catalogSql("UPDATE products SET visible=0 WHERE id='product-01'");
  await setShopBot(env.PLATFORM, shop, "93111");
  const mock = mockTelegram(["sent", "blocked", "unknown", "sent"]);
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    await dispatchBroadcasts(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop);
    expect(broadcastHistory(storage)[0]).toMatchObject({ id, total: 4, delivered: 2, active: false, deletable: true });
    await dispatchBroadcasts(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop);
  });
  expect(mock.requests).toHaveLength(4);
  expect(mock.requests.every((request) => request.url.includes(`bot${bot.token}/sendMessage`))).toBe(true);
  expect(mock.requests[0].body).toMatchObject({
    text: `${input.title}\n\n${input.text}`,
    entities: [{ type: "bold", offset: 0, length: input.title.length }],
    link_preview_options: { is_disabled: true },
  });
});
it("ДО-04: приоритет заказов и подтверждённый Retry-After", async () => {
  await started();
  const mock = mockTelegram(["retry", "sent", "sent", "sent", "sent"]);
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const now = Date.now();
    storage.sql.exec("INSERT INTO workday_notice(id,kind,expires_at) VALUES('priority','new',?)", now + 86400000);
    await dispatchBroadcasts(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop, now);
    expect(mock.requests).toHaveLength(0);
    storage.sql.exec("DELETE FROM workday_notice WHERE id='priority'");
    await dispatchBroadcasts(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop, now);
    expect(mock.requests).toHaveLength(1);
    await dispatchBroadcasts(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop, now + 119999);
    expect(mock.requests).toHaveLength(1);
    await dispatchBroadcasts(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop, now + 120000);
    expect(broadcastHistory(storage)[0].delivered).toBe(4);
  });
});
it("ДО-05/07: после завершения, 48 часов, частичное удаление и история после уборки", async () => {
  const { id } = await started();
  const mock = mockTelegram(["sent", "sent", "sent", "sent", "deleted", "missing", "blocked"]);
  await runInDurableObject(catalogStub(), async (_, { storage }) => {
    const now = Date.now();
    expect(() => requestBroadcastDeletion(storage, id, now)).toThrow("Рассылка отправляется");
    await dispatchBroadcasts(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop, now);
    storage.sql.exec("UPDATE broadcast_receipts SET sent_at=? WHERE chat='990000034'", now - 48 * 3600000);
    requestBroadcastDeletion(storage, id, now);
    await dispatchBroadcasts(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop, now);
    expect(broadcastHistory(storage, now)[0]).toMatchObject({
      delivered: 4,
      total: 4,
      deletionResult: "Удалено 2 из 4",
      deletable: true,
    });
    expect(broadcastHistory(storage, now + 48 * 3600000)[0].deletable).toBe(false);
    await dispatchBroadcasts(storage, { ...env, ENCRYPTION_KEY: botFixtureKey }, shop, now + 3 * 86400000 + 1);
    expect(storage.sql.exec("SELECT * FROM broadcast_receipts").toArray()).toEqual([]);
    expect(broadcastHistory(storage, now + 3 * 86400000)[0]).toMatchObject({
      delivered: 4,
      total: 4,
      deletionResult: "Удалено 2 из 4",
    });
  });
  expect(mock.requests.filter((r) => r.url.endsWith("/deleteMessage"))).toHaveLength(3);
});
