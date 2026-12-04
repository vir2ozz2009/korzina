import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, catalogStub } from "../catalog/testing";
import { buyer } from "../favorite-product/testing";
import { regularForecast } from "./forecast";
import { processRegularDue, regularMessage, scheduleRegular, validRegularEvent } from "./reminders";
import { changeRegularPeriod, disableRegular, subscription } from "./service";

beforeAll(setupPlatform);

import { add, cart, clock, get, post, purchase, select, setup, shop, state, zone } from "./testing";

it("T01/02/03/12: cart selection is a draft, expected versions and checkout atomically enable it", async () => {
  const f = await setup(15101);
  await add(f.headers);
  await select(f.headers, 14);
  expect((await state(f.headers)).enabled).toBe(false);
  const q = await (await post("quote", {}, f.headers)).json();
  expect(q).toBeTruthy();
  expect((await post("checkout", { quoteRevision: crypto.randomUUID(), payment: "cash" }, f.headers)).status).toBe(409);
  expect((await state(f.headers)).enabled).toBe(false);
  const { order, quote, key } = await purchase(f.headers);
  expect(order.regular).toBe(true);
  expect(order.totalMinor).toBe(100000);
  expect(await state(f.headers)).toMatchObject({ enabled: true, period: 14, offer: null });
  const replay = await post("checkout", { quoteRevision: quote.quoteRevision, payment: "cash" }, f.headers, key);
  expect(await replay.json()).toMatchObject({ number: order.number });
  expect((await get("regular-orders", await buyer(15102))).status).toBe(200);
  expect((await post("regular-orders/period", { period: 7, expectedVersion: 1 }, await buyer(15102))).status).toBe(400);
  expect((await post("regular-orders/period", { period: 7, expectedVersion: 0 }, f.headers)).status).toBe(409);
  expect((await post("regular-orders/period", { period: 30, expectedVersion: 1 }, f.headers)).status).toBe(200);
  expect((await state(f.headers)).period).toBe(30);
  expect((await getAuth("/api/seller/regular-orders?store=lavka")).status).toBe(401);
  const packer = await sellerFixture(shop, "employee", ["orders"]);
  expect((await getAuth("/api/seller/regular-orders?store=lavka", packer.headers)).status).toBe(403);
  expect((await post("regular-orders/disable", {})).status).toBe(401);
});
it("T04/05/08/16/24: one due event/offer, calendar expiry and message owns its order", async () => {
  const f = await setup(15103);
  await add(f.headers);
  await select(f.headers);
  const { order } = await purchase(f.headers);
  await clock(f.subject, "2026-12-03T02:00:00Z");
  const result = await runInDurableObject(catalogStub(), (_instance, ctx) => {
    const now = Date.parse("2026-12-10T03:00:00Z");
    expect(processRegularDue(ctx.storage, zone, true, true, now)).toBe(1);
    expect(processRegularDue(ctx.storage, zone, true, true, now)).toBe(0);
    const row = subscription(ctx.storage, f.subject);
    if (!row) throw new Error("Missing regular preference");
    const event = {
      recipient: "15103",
      order_number: order.number,
      event_key: `regular:${order.number}:${row.version}`,
    };
    expect(validRegularEvent(ctx.storage, event)).toBe(true);
    const message = regularMessage(ctx.storage, event, zone, new URL("https://demo.korzina.app/?shop=lavka"), now);
    expect(message.text).toContain("Вы заказывали");
    expect(message.text).toContain("Скидка 5% до 16 декабря");
    expect(message.reply_markup.inline_keyboard[0][0]).toMatchObject({
      web_app: { url: `https://demo.korzina.app/orders/${order.number}?shop=lavka&repeat=1` },
    });
    expect(processRegularDue(ctx.storage, zone, true, true, Date.parse("2027-01-31T03:00:00Z"))).toBe(0);
    return ctx.storage.sql.exec<{ ends_at: number }>("SELECT ends_at FROM promo_offers WHERE id=?", row.offer_id).one();
  });
  expect(result.ends_at).toBe(Date.parse("2026-12-16T17:00:00Z"));
});
it("T06/07/11/13/14/22: old message repeats original snapshot; disable/pause cancel pending jobs, keep marks", async () => {
  const f = await setup(15104);
  await add(f.headers);
  await select(f.headers);
  const { order } = await purchase(f.headers);
  await clock(f.subject, "2026-12-03T02:00:00Z");
  await runInDurableObject(catalogStub(), (_i, ctx) => {
    processRegularDue(ctx.storage, zone, true, true, Date.parse("2026-12-10T03:00:00Z"));
    changeRegularPeriod(ctx.storage, f.subject, 14, 1, zone, Date.parse("2026-12-10T04:00:00Z"));
    expect(
      ctx.storage.sql.exec("SELECT event_key FROM order_notification_outbox WHERE kind='regular'").toArray(),
    ).toHaveLength(0);
    expect(subscription(ctx.storage, f.subject)?.offer_id).toBeTruthy();
  });
  await add(f.headers, "sku-02");
  const next = await purchase(f.headers);
  const preview = await get(`orders/${order.number}/repeat`, f.headers);
  expect(preview.status).toBe(200);
  expect(await preview.json()).toMatchObject({ lines: [{ variantId: "sku-01" }] });
  await catalogSql("UPDATE orders SET snapshot=json_set(snapshot,'$.lines',json('[]')) WHERE number=?", order.number);
  expect(await (await get(`orders/${order.number}/repeat`, f.headers)).json()).toMatchObject({
    lines: [{ variantId: "sku-01" }],
  });
  expect((await get(`orders/${order.number}/repeat`, await buyer(15105))).status).toBe(404);
  const off = await post("regular-orders/disable", {}, f.headers);
  expect(off.status).toBe(200);
  expect((await state(f.headers)).enabled).toBe(false);
  const list = await (await getAuth("/api/seller/orders?store=lavka&regular=1", f.owner.headers)).json<{
    orders: { number: number }[];
  }>();
  expect(list.orders.map((x) => x.number)).toContain(order.number);
  expect(list.orders.map((x) => x.number)).toContain(next.order.number);
});
it("T09/10/15/20/23/25: early issue is next-order-only, one real winning discount, cancellation restores once", async () => {
  const f = await setup(15106);
  await add(f.headers);
  await select(f.headers);
  await purchase(f.headers);
  await add(f.headers);
  const early = await purchase(f.headers);
  expect(early.order.totalMinor).toBe(100000);
  expect((await state(f.headers)).offer?.rateBps).toBe(500);
  await add(f.headers);
  const discounted = await cart(f.headers);
  expect(discounted.totalMinor).toBe(95000);
  expect(discounted.adjustments[0]).toMatchObject({ source: "regular", label: "За регулярный заказ", amount: -5000 });
  expect(await (await get("cart/personal-offers", f.headers)).json()).toEqual([]);
  expect((await (await get("profile/offers", f.headers)).json<{ items: unknown[] }>()).items).toEqual([]);
  expect(
    (
      await post(
        "cart",
        { personalOfferId: discounted.adjustments[0].sourceId, expectedRevision: discounted.revision },
        f.headers,
      )
    ).status,
  ).toBe(400);
  const paid = await purchase(f.headers);
  expect(paid.order.totalMinor).toBe(95000);
  const key = crypto.randomUUID();
  expect((await post(`orders/${paid.order.number}/cancel`, { expectedVersion: 0 }, f.headers, key)).status).toBe(200);
  expect((await post(`orders/${paid.order.number}/cancel`, { expectedVersion: 0 }, f.headers, key)).status).toBe(200);
  const uses = await catalogSql("SELECT released_at FROM promo_uses WHERE order_number=?", paid.order.number);
  expect(uses).toHaveLength(1);
  expect(uses[0].released_at).toBeTypeOf("number");
  await add(f.headers);
  expect((await cart(f.headers)).totalMinor).toBe(95000);
});
it("T18/26/27/28: forecast sums packs/unique buyers, indexed range and active regular list survive pause", async () => {
  const f = await setup(15107);
  await add(f.headers);
  await select(f.headers);
  const { order } = await purchase(f.headers);
  const result = await runInDurableObject(catalogStub(), async (_i, ctx) => {
    const now = Date.parse("2026-12-04T03:00:00Z");
    ctx.storage.sql.exec(
      "UPDATE regular_subscriptions SET due_at=?,last_created=? WHERE customer=?",
      Date.parse("2026-12-06T03:00:00Z"),
      Date.parse("2026-11-29T02:00:00Z"),
      f.subject,
    );
    const forecast = regularForecast(ctx.storage, zone, now);
    expect(forecast.rows[0]).toMatchObject({ variantId: "sku-01", quantity: 1, buyers: 1 });
    const plan = ctx.storage.sql
      .exec<{ detail: string }>(
        "EXPLAIN QUERY PLAN SELECT last_order FROM regular_subscriptions WHERE enabled=1 AND due_at>? AND due_at<?",
        now,
        now + 7 * 86400000,
      )
      .toArray();
    expect(plan.some((x) => x.detail.includes("regular_due"))).toBe(true);
    const earlier = Date.now() + 600_000;
    await ctx.storage.setAlarm(earlier);
    await scheduleRegular(ctx.storage, now);
    expect(await ctx.storage.getAlarm()).toBe(earlier);
    disableRegular(ctx.storage, f.subject);
    return subscription(ctx.storage, f.subject);
  });
  expect(result?.last_order).toBe(order.number);
  expect(
    (
      await postAuth(
        "/api/seller/regular-orders?store=lavka",
        { active: false, rateBps: 0, expectedVersion: 1 },
        f.owner.headers,
      )
    ).status,
  ).toBe(200);
  expect(await (await getAuth("/api/seller/regular-orders/forecast?store=lavka", f.owner.headers)).json()).toEqual({
    rows: [],
    next: null,
  });
  expect(
    (
      await (
        await getAuth("/api/seller/regular-orders/orders?store=lavka", f.owner.headers)
      ).json<{ orders: unknown[] }>()
    ).orders,
  ).toHaveLength(5);
});
