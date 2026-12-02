import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { signIn } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { buyer, confirm, get, post, sellerPath, shop, terms } from "./testing";

beforeAll(setupPlatform);
afterEach(() => vi.useRealTimers());

it("ЛТ-03/06/07/13/15/16: versioned self selection, future boundary, replay, unavailable replacement and shop zone change", async () => {
  vi.useFakeTimers({ now: new Date("2026-12-02T11:00:00Z"), toFake: ["Date"] });
  const owner = await sellerFixture(shop);
  const a = await buyer(12346);
  const b = await buyer(12347);
  const c = await buyer(12348);
  const guest = await signIn("+84912345678");
  const publish = (expectedRevision: number, fields: object = {}) =>
    postAuth(sellerPath, { action: "publish", expectedRevision, terms: { ...terms, ...fields } }, owner.headers);
  expect((await get("")).status).toBe(401);
  expect((await get("", guest)).status).toBe(401);
  expect((await getAuth("/api/favorite-product?shop=test2", a)).status).toBe(401);
  expect((await publish(0, { durationDays: 7 })).status).toBe(200);
  expect((await get("/products", a)).headers.get("Cache-Control")).toContain("no-store");
  const input = await confirm("sku-01", a);
  await catalogSql("UPDATE variants SET price_minor=123000 WHERE id='sku-01'");
  const changedPrice = await post("", input, a);
  expect(changedPrice.status).toBe(409);
  expect(await changedPrice.json()).toMatchObject({ error: { code: "PRICE_CHANGED" } });
  const current = await confirm("sku-01", a);
  const keys = [crypto.randomUUID(), crypto.randomUUID()];
  const expectedCurrent = { productId: "product-01", startAt: Date.now(), endAt: Date.parse("2026-12-08T17:00:00Z") };
  const replay = (key: string) => post("", current, { ...a, "Idempotency-Key": key });
  const race = await Promise.all(keys.map(replay));
  expect(race.map(({ status }) => status).sort()).toEqual([200, 409]);
  const key = keys[race.findIndex(({ status }) => status === 200)];
  const saved = await (await post("/result", { key }, a)).json<{ result: object | null }>();
  expect(saved.result).toMatchObject({ choiceRevision: 1, current: expectedCurrent, future: null });
  expect(await (await replay(key)).json()).toEqual(saved.result);
  expect(await (await post("/result", { key }, b)).json()).toEqual({ result: null });
  expect(await (await get("", b)).json()).toMatchObject({ current: null, future: null });
  expect((await post("", await confirm("sku-01", c), c)).status).toBe(200);
  const same = await confirm("sku-01", a);
  expect(await (await post("", same, a)).json()).toMatchObject({ choiceRevision: 1, current: expectedCurrent });
  expect((await publish(1, { rateBps: 1000, startMode: "next-day", durationDays: 7, changeDays: 3 })).status).toBe(200);
  expect(await (await get("", a)).json()).toMatchObject({ current: expectedCurrent, program: { rateBps: 1000 } });
  const blocked = await post("", await confirm("sku-05", a), a);
  expect(blocked.status).toBe(409);
  expect(await blocked.json()).toMatchObject({ error: { code: "FAVORITE_CHANGE_TOO_EARLY" } });
  vi.setSystemTime(new Date("2026-12-02T18:00:00Z"));
  const scheduled = await post("", await confirm("sku-05", a), a);
  expect(scheduled.status).toBe(200);
  expect(await scheduled.json()).toMatchObject({
    current: expectedCurrent,
    future: {
      productId: "product-05",
      startAt: Date.parse("2026-12-03T17:00:00Z"),
      endAt: Date.parse("2026-12-10T17:00:00Z"),
    },
    activeProductId: "product-01",
  });
  expect((await post("", await confirm("sku-05", c), c)).status).toBe(200);
  await catalogSql("UPDATE products SET visible=0 WHERE id='product-01'");
  expect(await (await get("", c)).json()).toMatchObject({
    canChange: true,
    current: { unavailable: true, name: null, image: null },
    future: { productId: "product-05", unavailable: false },
  });
  const closed = (await (await get("/confirmation/sku-09", c)).json<{ current: Record<string, unknown> }>()).current;
  expect(closed).toMatchObject({ name: null, image: null, unavailable: true });
  expect(closed.variantId).toBeUndefined();
  expect(closed.soldOut).toBeUndefined();
  const third = await post("", await confirm("sku-09", c), c);
  expect(third.status).toBe(200);
  expect(await third.json()).toMatchObject({
    activeProductId: null,
    current: { productId: "product-01", unavailable: true },
    future: { productId: "product-09" },
  });
  expect(await (await get("", c)).json()).toMatchObject({ canChange: false, reason: "change-too-early" });
  const again = await post("", await confirm("sku-13", c), c);
  expect(again.status).toBe(409);
  expect(await again.json()).toMatchObject({ error: { code: "FAVORITE_CHANGE_TOO_EARLY" } });
  await catalogSql("UPDATE products SET visible=0 WHERE id='product-09'");
  expect(await (await post("", await confirm("sku-13", c), c)).json()).toMatchObject({
    current: { productId: "product-01", unavailable: true },
    future: { productId: "product-13" },
    canChange: false,
  });
  await catalogSql("UPDATE products SET visible=1 WHERE id='product-09'");
  await catalogSql("UPDATE products SET visible=1 WHERE id='product-01'");
  await catalogSql("UPDATE variants SET stock=0 WHERE product_id='product-05'");
  await catalogSql("UPDATE catalog_state SET hide_out_of_stock=1 WHERE id=1");
  expect(await (await get("", a)).json()).toMatchObject({ future: { productId: "product-05", unavailable: false } });
  expect(await (await get("/products", a)).json()).not.toMatchObject({
    items: expect.arrayContaining([expect.objectContaining({ productId: "product-05" })]),
  });
  await catalogSql("UPDATE products SET visible=0 WHERE id='product-05'");
  expect(await (await get("", a)).json()).toMatchObject({ current: expectedCurrent, future: { unavailable: true } });
  const replaced = await post("", await confirm("sku-09", a), a);
  expect(replaced.status).toBe(200);
  expect(await replaced.json()).toMatchObject({ current: expectedCurrent, future: { productId: "product-09" } });
  await catalogSql("UPDATE settings SET value=json_set(value,'$.timeZone','UTC') WHERE key='receiving_schedule'");
  expect(await (await get("", a)).json()).toMatchObject({
    timeZone: "UTC",
    current: { ...expectedCurrent, effectiveEndAt: Date.parse("2026-12-03T17:00:00Z") },
    future: { startAt: Date.parse("2026-12-03T17:00:00Z"), timeZone: "Asia/Ho_Chi_Minh" },
  });
  vi.setSystemTime(new Date("2026-12-03T17:00:00Z"));
  expect(await (await get("", a)).json()).toMatchObject({
    current: { productId: "product-09" },
    future: null,
    activeProductId: "product-09",
  });
});
