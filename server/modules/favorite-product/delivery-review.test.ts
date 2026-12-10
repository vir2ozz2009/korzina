import { beforeAll, expect, it, vi } from "vitest";
import type { Cart } from "../../../src/shared/contracts/cart";
import { weekdays } from "../../../src/shared/contracts/receiving-time";
import { getAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { buy, getQuote } from "../checkout/testing";
import { favoritePricingFixture } from "./pricing-fixture";

beforeAll(setupPlatform);
const address = { mode: "delivery", address: "Учебный дом", apartment: "1", point: { lat: 10.7769, lon: 106.7009 } };
async function setup() {
  const { actor, read } = await favoritePricingFixture();
  await catalogSql(
    "UPDATE settings SET value=json_set(value,'$.delivery.mode','text','$.delivery.tariff',json('{\"kind\":\"fixed\",\"feeMinor\":3000}')) WHERE key='fulfillment'",
  );
  const cart = await (
    await buy("cart", { variantId: "sku-01", quantity: 1, expectedRevision: 2 }, actor.Cookie)
  ).json<Cart>();
  expect(cart.totalMinor).toBe(8000);
  const delivery = () =>
    buy("receiving", { receiving: address, expectedRevision: cart.revision, complete: true }, actor.Cookie);
  return { actor, read, delivery };
}

it.each(["read", "edit"])(
  "FIX2 одна смена времени не подтверждает рост после окончания бесплатной доставки (%s)",
  async (first) => {
    const { actor, read, delivery } = await setup();
    const ends = Date.now() + 60000;
    const terms = {
      name: "Бесплатная доставка",
      kind: "automatic",
      delivery: true,
      scope: { type: "all" },
      discount: { type: "fixed", value: 0 },
      confirmed: false,
    };
    await catalogSql(
      "INSERT INTO promo_offers(id,revision,state,kind,ends_at,terms,actor,updated_at) VALUES('free-boundary',1,'published','automatic',?,?,'seller',?)",
      ends,
      JSON.stringify(terms),
      Date.now(),
    );
    try {
      expect((await delivery()).status).toBe(200);
      const before = await read();
      expect(before).toMatchObject({ totalMinor: 8000, delivery: { feeMinor: 0, baseMinor: 3000 } });
      expect(before.review).toBeUndefined();
      await catalogSql(
        "UPDATE settings SET value=json_set(value,'$.delivery.mode','day','$.delivery.days',json(?)) WHERE key='receiving_schedule'",
        JSON.stringify(Object.fromEntries(weekdays.map((day) => [day, [{ start: "09:00", end: "20:00" }]]))),
      );
      const availability = await (await getAuth("/api/receiving/availability?shop=lavka&method=delivery")).json<{
        days: { date: string }[];
      }>();
      const time = { date: availability.days[1].date };
      const saved = await buy("receiving/time", { expectedRevision: before.revision, time }, actor.Cookie);
      expect(await saved.json()).toMatchObject({ time, revision: before.revision + 1 });
      vi.useFakeTimers({ now: ends, toFake: ["Date"] });
      if (first === "edit") {
        const edit = await buy(
          "cart",
          { variantId: "sku-01", quantity: 2, expectedRevision: before.revision + 1 },
          actor.Cookie,
        );
        expect(await edit.json()).toMatchObject({ error: { code: "QUOTE_CHANGED" } });
      }
      const after = await read();
      expect(after).toMatchObject({
        lines: [{ quantity: 1 }],
        totalMinor: 8000,
        delivery: { feeMinor: 3000 },
        review: { beforeMinor: 8000, includesDelivery: true },
      });
      expect(await (await buy("quote", {}, actor.Cookie)).json()).toMatchObject({ error: { code: "QUOTE_CHANGED" } });
      expect((await buy("cart", { confirm: true, expectedRevision: after.revision }, actor.Cookie)).status).toBe(200);
      expect(await getQuote(actor.Cookie)).toMatchObject({ totalMinor: 11000, time });
    } finally {
      vi.useRealTimers();
      await catalogSql("DELETE FROM promo_offers WHERE id='free-boundary'");
    }
  },
);

it("FIX2 явный выбор доставки принимает выбранные 30 ₽; повышение продавцом до 50 ₽ до первого чтения требует подтверждения", async () => {
  const { actor, delivery, read } = await setup();
  expect((await delivery()).status).toBe(200);
  await catalogSql(
    "UPDATE settings SET value=json_set(value,'$.delivery.mode','text','$.delivery.tariff',json('{\"kind\":\"fixed\",\"feeMinor\":5000}')) WHERE key='fulfillment'",
  );
  const cart = await read();
  expect(cart).toMatchObject({
    totalMinor: 8000,
    delivery: { feeMinor: 5000 },
    review: { beforeMinor: 11000, includesDelivery: true },
  });
  expect(await (await buy("quote", {}, actor.Cookie)).json()).toMatchObject({ error: { code: "QUOTE_CHANGED" } });
});

it("FIX2 явная смена самовывоза на доставку по известному тарифу не требует повторного подтверждения", async () => {
  const { actor, delivery, read } = await setup();
  expect((await delivery()).status).toBe(200);
  expect((await read()).review).toBeUndefined();
  expect(await getQuote(actor.Cookie)).toMatchObject({ totalMinor: 11000, deliveryMinor: 3000 });
});

it("FIX2 выбор самовывоза сохраняет 80 ₽ без предупреждения, даже если прежний адрес к этому моменту подорожал", async () => {
  const { actor, delivery, read } = await setup();
  await catalogSql(
    "UPDATE settings SET value=json_set(value,'$.delivery.mode','text','$.delivery.tariff',json(?)) WHERE key='fulfillment'",
    JSON.stringify({ kind: "free" }),
  );
  expect((await delivery()).status).toBe(200);
  const accepted = await read();
  expect(accepted.delivery?.feeMinor).toBe(0);
  await catalogSql(
    "UPDATE settings SET value=json_set(value,'$.delivery.mode','text','$.delivery.tariff',json(?)) WHERE key='fulfillment'",
    JSON.stringify({ kind: "fixed", feeMinor: 3000 }),
  );
  expect(
    (
      await buy(
        "receiving",
        { receiving: { mode: "pickup" }, expectedRevision: accepted.revision, complete: true },
        actor.Cookie,
      )
    ).status,
  ).toBe(200);
  const selected = await read();
  expect(selected.totalMinor).toBe(8000);
  expect(selected.review).toBeUndefined();
  expect(await getQuote(actor.Cookie)).toMatchObject({ totalMinor: 8000 });
});
