import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { cleanupRecords } from "../../shop/cleanup";
import { postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, catalogStub } from "../catalog/testing";
import { buyer, confirm, get, post, sellerPath, shop, terms } from "./testing";

beforeAll(setupPlatform);
afterEach(() => vi.useRealTimers());

it("ЛТ-06/18: renewal waits for expiry, repeats participation, preserves change day and survives cleanup", async () => {
  const initial = Date.parse("2026-12-02T16:50:00Z");
  vi.useFakeTimers({ now: initial, toFake: ["Date"] });
  const owner = await sellerFixture(shop);
  const customer = await buyer(2017);
  const publish = (expectedRevision: number, fields: object) =>
    postAuth(sellerPath, { action: "publish", expectedRevision, terms: { ...terms, ...fields } }, owner.headers);
  expect((await publish(0, { durationDays: 1, changeDays: 3 })).status).toBe(200);
  const original = await confirm("sku-01", customer);
  const key = crypto.randomUUID();
  expect((await post("", original, { ...customer, "Idempotency-Key": key })).status).toBe(200);
  expect(await (await get("", customer)).json()).toMatchObject({
    current: { variantId: "sku-01", soldOut: false },
    canRenew: false,
    nextChangeAt: Date.parse("2026-12-02T17:00:00Z"),
    changeAllowedAt: Date.parse("2026-12-04T17:00:00Z"),
  });
  expect(await (await post("", await confirm("sku-01", customer, "renew"), customer)).json()).toMatchObject({
    error: { code: "FAVORITE_NOT_RENEWABLE" },
  });
  expect(
    (await publish(1, { startMode: "next-day", durationDays: 1, threshold: { windowDays: 2, amountMinor: 100 } }))
      .status,
  ).toBe(200);
  vi.setSystemTime(new Date("2026-12-02T17:00:00Z"));
  expect(await (await get("", customer)).json()).toMatchObject({ activeProductId: null, canRenew: false });
  expect(await (await post("", await confirm("sku-01", customer, "renew"), customer)).json()).toMatchObject({
    error: { code: "FAVORITE_PURCHASES_REQUIRED" },
  });
  await catalogSql(
    "INSERT INTO favorite_product_purchases(number,customer,qualified_at,amount_minor) VALUES(1,'telegram:2017',?,100)",
    Date.now(),
  );
  const renew = await post("", await confirm("sku-01", customer, "renew"), customer);
  expect(renew.status).toBe(200);
  expect(await (await get("/prices", customer)).json()).toMatchObject({
    futureStartAt: Date.parse("2026-12-03T17:00:00Z"),
    futureUnavailable: false,
  });
  expect(await renew.json()).toMatchObject({
    choiceRevision: 2,
    changeAllowedAt: Date.parse("2026-12-04T17:00:00Z"),
    future: { productId: "product-01", startAt: Date.parse("2026-12-03T17:00:00Z") },
  });
  expect(await (await post("", await confirm("sku-01", customer, "renew"), customer)).json()).toMatchObject({
    error: { code: "FAVORITE_NOT_RENEWABLE" },
  });
  vi.setSystemTime(new Date("2026-12-03T17:00:01Z"));
  await runInDurableObject(catalogStub(), (_instance, { storage }) => cleanupRecords(storage));
  expect(await (await post("/result", { key }, customer)).json()).toEqual({ result: null });
  expect(await (await post("", original, { ...customer, "Idempotency-Key": key })).json()).toMatchObject({
    error: { code: "VERSION_CONFLICT" },
  });
  expect(await (await get("", customer)).json()).toMatchObject({
    activeProductId: "product-01",
    future: null,
    choiceRevision: 2,
    changeAllowedAt: Date.parse("2026-12-04T17:00:00Z"),
  });
});
